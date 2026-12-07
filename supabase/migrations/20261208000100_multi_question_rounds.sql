-- SOSMIN - Multi-question rounds + extended duration
-- 1. Adds rooms.questions_per_round (1..20, default 1) and raises max duration to 10800s (3 hours).
-- 2. Allows multiple round_questions & answers per team_round (keyed by round_question_id).
-- 3. Updates create_room, update_room, distribute_for_level, start_answering,
--    submit_answer, recalculate_round_scores, get_room_state, get_my_question,
--    and get_review_round.

-- ---------------------------------------------------------------------------
-- 1. Schema updates
-- ---------------------------------------------------------------------------
alter table public.rooms
  add column if not exists questions_per_round int not null default 1;

alter table public.rooms
  drop constraint if exists rooms_questions_per_round_check;
alter table public.rooms
  add constraint rooms_questions_per_round_check
  check (questions_per_round between 1 and 20);

do $$
declare
  v_con record;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'rooms'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%question_duration_seconds%'
  loop
    execute format('alter table public.rooms drop constraint if exists %I', v_con.conname);
  end loop;
end $$;

alter table public.rooms
  add constraint rooms_question_duration_seconds_check
  check (question_duration_seconds between 10 and 10800);

alter table public.team_question_history
  drop constraint if exists team_question_history_round_id_team_id_key;

create unique index if not exists team_question_history_round_team_question_uq
  on public.team_question_history (round_id, team_id, question_id);

alter table public.answers
  add column if not exists round_question_id uuid references public.round_questions(id) on delete cascade;

update public.answers a
   set round_question_id = rq.id
  from public.round_questions rq
 where rq.team_round_id = a.team_round_id
   and rq.sequence = 1
   and a.round_question_id is null;

alter table public.answers
  drop constraint if exists answers_team_round_id_key;

create unique index if not exists answers_round_question_uq
  on public.answers (round_question_id)
  where round_question_id is not null;

create index if not exists answers_round_question_idx
  on public.answers (round_question_id);

-- ---------------------------------------------------------------------------
-- 2. Room creation & settings RPCs
-- ---------------------------------------------------------------------------
drop function if exists public.create_room(text, int, int);

create or replace function public.create_room(
  p_name text,
  p_max_teams int default 8,
  p_duration int default 300,
  p_questions_per_round int default 1
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_id uuid;
  i int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'INVALID_TRANSITION'; end if;
  if p_max_teams not between 2 and 20 then raise exception 'INVALID_TRANSITION'; end if;
  if p_duration not between 10 and 10800 then raise exception 'INVALID_TRANSITION'; end if;
  if p_questions_per_round not between 1 and 20 then raise exception 'INVALID_TRANSITION'; end if;

  for i in 1..5 loop
    v_code := public.generate_room_code();
    begin
      insert into public.rooms (
        room_code, room_name, host_id, max_teams,
        question_duration_seconds, questions_per_round
      )
      values (
        v_code, btrim(p_name), v_uid, p_max_teams,
        p_duration, p_questions_per_round
      )
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_id := null;
    end;
  end loop;

  if v_id is null then raise exception 'CODE_GENERATION_FAILED'; end if;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_id, v_uid, 'room_created', jsonb_build_object('code', v_code));

  return jsonb_build_object('ok', true, 'room_id', v_id, 'room_code', v_code);
end;
$$;

drop function if exists public.update_room(uuid, text, int, int);

create or replace function public.update_room(
  p_room_id uuid,
  p_name text,
  p_max_teams int,
  p_duration int,
  p_questions_per_round int default 1
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'waiting' then raise exception 'INVALID_TRANSITION'; end if;
  if length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'INVALID_TRANSITION'; end if;
  if p_max_teams not between 2 and 20 then raise exception 'INVALID_TRANSITION'; end if;
  if p_max_teams < (select count(*) from public.teams where room_id = p_room_id) then
    raise exception 'INVALID_TRANSITION';
  end if;
  if p_duration not between 10 and 10800 then raise exception 'INVALID_TRANSITION'; end if;
  if p_questions_per_round not between 1 and 20 then raise exception 'INVALID_TRANSITION'; end if;

  update public.rooms
     set room_name = btrim(p_name),
         max_teams = p_max_teams,
         question_duration_seconds = p_duration,
         questions_per_round = p_questions_per_round
   where id = p_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Question distribution & round start_answering
-- ---------------------------------------------------------------------------
create or replace function public.distribute_for_level(
  p_round_id uuid,
  p_level int
)
returns table (team_round_id uuid, question_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  v_room uuid;
  v_team uuid;
  v_total int;
  v_matched int;
begin
  select room_id into v_room from public.rounds where id = p_round_id;
  if v_room is null then raise exception 'ROUND_NOT_FOUND'; end if;

  drop table if exists pg_temp.allowed_pairs;
  drop table if exists pg_temp.matching;

  create temp table pg_temp.allowed_pairs (
    team_round_id uuid not null,
    question_id uuid not null,
    primary key (team_round_id, question_id)
  ) on commit drop;

  create temp table pg_temp.matching (
    team_round_id uuid primary key,
    question_id uuid not null unique
  ) on commit drop;

  insert into pg_temp.allowed_pairs (team_round_id, question_id)
  select tr.id, q.id
  from public.team_rounds tr
  join public.questions q
    on q.difficulty_level = tr.selected_level and q.is_active
  where tr.round_id = p_round_id
    and tr.status = 'selecting'
    and tr.selected_level = p_level
    and not exists (
      select 1 from public.team_question_history h
      where h.room_id = v_room
        and h.team_id = tr.team_id
        and h.question_id = q.id
    )
    and not exists (
      select 1 from public.round_questions rq
      where rq.round_id = p_round_id
        and rq.question_id = q.id
    );

  select count(*) into v_total
  from public.team_rounds
  where round_id = p_round_id and status = 'selecting' and selected_level = p_level;

  for v_team in
    select ap.team_round_id
    from pg_temp.allowed_pairs ap
    group by ap.team_round_id
    order by count(*), ap.team_round_id
  loop
    if exists (select 1 from pg_temp.matching m where m.team_round_id = v_team) then
      continue;
    end if;
    if not public.kuhn_try(v_team, array[]::uuid[]) then
      raise exception 'INSUFFICIENT_QUESTIONS';
    end if;
  end loop;

  select count(*) into v_matched from pg_temp.matching;
  if v_matched <> v_total then
    raise exception 'INSUFFICIENT_QUESTIONS';
  end if;

  return query select m.team_round_id, m.question_id from pg_temp.matching m;
end;
$$;

create or replace function public.start_answering(p_round_id uuid, p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_room public.rooms%rowtype;
  v_missing int;
  v_teams int;
  v_seq int;
  v_level int;
  v_pair record;
  v_count int := 0;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.rooms where id = v_round.room_id for update;
  if v_room.status = 'paused' then raise exception 'ROOM_PAUSED'; end if;
  if v_round.status <> 'selecting' then raise exception 'INVALID_TRANSITION'; end if;

  perform pg_advisory_xact_lock(hashtext('room:' || v_room.id::text));

  select count(*) into v_teams
  from public.team_rounds
  where round_id = p_round_id and status = 'selecting';

  if v_teams = 0 then raise exception 'INVALID_TRANSITION'; end if;

  select count(*) into v_missing
  from public.team_rounds
  where round_id = p_round_id and status = 'selecting' and selected_level is null;

  if v_missing > 0 then
    if p_force then
      update public.team_rounds
         set status = 'skipped'
       where round_id = p_round_id and status = 'selecting' and selected_level is null;
    else
      raise exception 'INVALID_TRANSITION';
    end if;
  end if;

  if not exists (
    select 1 from public.team_rounds
    where round_id = p_round_id and status = 'selecting' and selected_level is not null
  ) then
    raise exception 'INVALID_TRANSITION';
  end if;

  for v_seq in 1..greatest(1, v_room.questions_per_round) loop
    for v_level in 1..4 loop
      for v_pair in
        select * from public.distribute_for_level(p_round_id, v_level) d
      loop
        insert into public.round_questions (round_id, team_round_id, question_id, sequence, max_points)
        select p_round_id, v_pair.team_round_id, v_pair.question_id, v_seq, q.base_points
        from public.questions q where q.id = v_pair.question_id;

        insert into public.team_question_history (room_id, team_id, round_id, question_id)
        select v_room.id, tr.team_id, p_round_id, v_pair.question_id
        from public.team_rounds tr where tr.id = v_pair.team_round_id;

        v_count := v_count + 1;
      end loop;
    end loop;
  end loop;

  update public.team_rounds
     set status = 'answering'
   where round_id = p_round_id and status = 'selecting' and selected_level is not null;

  update public.rounds
     set status = 'answering',
         started_at = now(),
         ends_at = now() + make_interval(secs => v_room.question_duration_seconds)
   where id = p_round_id;

  update public.rooms
     set status = 'active'
   where id = v_room.id and status = 'waiting';

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_room.id, auth.uid(), 'answering_started',
          jsonb_build_object('round_id', p_round_id, 'assigned', v_count));

  return jsonb_build_object('ok', true, 'assigned', v_count);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Answer submission & scoring
-- ---------------------------------------------------------------------------
create or replace function public.submit_answer(
  p_team_round_id uuid,
  p_answer_data jsonb
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_tr public.team_rounds%rowtype;
  v_round public.rounds%rowtype;
  v_room public.rooms%rowtype;
  v_rq public.round_questions%rowtype;
  v_q public.questions%rowtype;
  v_key jsonb;
  v_is_correct boolean;
  v_status public.grading_status := 'pending';
  v_score int;
  v_pid uuid;
  v_answer_id uuid;
  v_label text;
  v_max_length int;
  v_item_data jsonb;
  v_items jsonb;
  v_found_item jsonb;
  v_elem jsonb;
  v_total_max int := 0;
  v_total_score int := 0;
  v_has_pending boolean := false;
  v_submitted_count int := 0;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_answer_data is null then raise exception 'INVALID_ANSWER'; end if;
  if pg_column_size(p_answer_data) > 65536 then raise exception 'INVALID_ANSWER'; end if;

  select * into v_tr from public.team_rounds where id = p_team_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  select tm.participant_id into v_pid
  from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  where tm.team_id = v_tr.team_id
    and p.auth_user_id = auth.uid()
    and tm.is_representative
  limit 1;

  if v_pid is null then
    if exists (
      select 1 from public.team_members tm
      join public.participants p on p.id = tm.participant_id
      where tm.team_id = v_tr.team_id and p.auth_user_id = auth.uid()
    ) then
      raise exception 'NOT_REPRESENTATIVE';
    else
      raise exception 'NOT_TEAM_MEMBER';
    end if;
  end if;

  select * into v_round from public.rounds where id = v_tr.round_id;
  select * into v_room from public.rooms where id = v_tr.room_id;

  if v_room.status = 'paused' or v_round.paused_at is not null then raise exception 'ROOM_PAUSED'; end if;
  if v_tr.status <> 'answering' then
    if v_tr.status in ('submitted', 'timeout', 'skipped') then
      raise exception 'ALREADY_SUBMITTED';
    end if;
    raise exception 'ROUND_NOT_ANSWERING';
  end if;
  if v_round.ends_at is null or now() >= v_round.ends_at then raise exception 'ROUND_TIME_UP'; end if;
  if exists (select 1 from public.answers where team_round_id = v_tr.id) then
    raise exception 'ALREADY_SUBMITTED';
  end if;

  if p_answer_data ? 'answers' then
    if jsonb_typeof(p_answer_data->'answers') <> 'array' then
      raise exception 'INVALID_ANSWER';
    end if;
    v_items := p_answer_data->'answers';
  else
    v_items := null;
  end if;

  for v_rq in
    select * from public.round_questions
     where team_round_id = v_tr.id
     order by sequence
  loop
    if v_items is not null then
      v_found_item := null;
      for v_elem in select * from jsonb_array_elements(v_items) loop
        if (v_elem->>'round_question_id') = v_rq.id::text then
          v_found_item := v_elem->'data';
          exit;
        end if;
      end loop;
      if v_found_item is null then raise exception 'INVALID_ANSWER'; end if;
      v_item_data := v_found_item;
    else
      if v_rq.sequence <> 1 then
        raise exception 'INVALID_ANSWER';
      end if;
      v_item_data := p_answer_data;
    end if;

    select * into v_q from public.questions where id = v_rq.question_id;
    select answer_data into v_key from public.question_answer_keys where question_id = v_q.id;
    if v_key is null then raise exception 'QUESTION_KEY_MISSING'; end if;

    v_is_correct := null;
    v_score := null;
    v_status := 'pending';

    if v_q.question_type = 'multiple_choice' then
      v_label := upper(btrim(coalesce(v_item_data->>'option_label', '')));
      if v_label = '' then raise exception 'INVALID_ANSWER'; end if;
      if not exists (
        select 1 from public.question_options
        where question_id = v_q.id and upper(option_label) = v_label
      ) then raise exception 'INVALID_ANSWER'; end if;
      v_is_correct := v_label = upper(btrim(coalesce(v_key->>'option_label', '')));
      v_score := case when v_is_correct then v_rq.max_points else 0 end;
      v_status := 'auto_graded';
    elsif v_q.question_type = 'true_false' then
      if jsonb_typeof(v_item_data->'value') is distinct from 'boolean' then
        raise exception 'INVALID_ANSWER';
      end if;
      v_is_correct := (v_item_data->>'value')::boolean = (v_key->>'value')::boolean;
      v_score := case when v_is_correct then v_rq.max_points else 0 end;
      v_status := 'auto_graded';
    else
      if coalesce(length(btrim(v_item_data->>'text')), 0) = 0 then
        raise exception 'INVALID_ANSWER';
      end if;
      v_max_length := case when v_q.question_type = 'essay' then 5000 else 10000 end;
      if length(v_item_data->>'text') > v_max_length then
        raise exception 'INVALID_ANSWER';
      end if;
    end if;

    insert into public.answers (
      team_round_id, round_question_id, submitted_by, answer_data, max_points,
      is_correct, score_awarded, grading_status, submitted_at, graded_at
    ) values (
      v_tr.id, v_rq.id, v_pid, v_item_data, v_rq.max_points,
      v_is_correct, v_score, v_status, now(),
      case when v_status <> 'pending' then now() else null end
    ) returning id into v_answer_id;

    v_submitted_count := v_submitted_count + 1;
    v_total_max := v_total_max + v_rq.max_points;
    if v_status = 'pending' then
      v_has_pending := true;
    else
      v_total_score := v_total_score + coalesce(v_score, 0);
    end if;
  end loop;

  if v_submitted_count = 0 then raise exception 'ROUND_NOT_ANSWERING'; end if;

  update public.team_rounds
     set status = 'submitted', submitted_at = now()
   where id = v_tr.id;

  perform public.recalculate_round_scores(v_tr.round_id);

  insert into public.room_events (room_id, actor_participant_id, event_type, payload)
  values (v_tr.room_id, v_pid, 'answer_submitted',
          jsonb_build_object('team_round_id', v_tr.id, 'count', v_submitted_count));

  return jsonb_build_object(
    'ok', true,
    'answer_id', v_answer_id,
    'grading_status', case when v_has_pending then 'pending' else 'auto_graded' end,
    'score', case when v_has_pending then null else v_total_score end,
    'max_points', v_total_max
  );
end;
$$;

create or replace function public.recalculate_round_scores(p_round_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.scores
    (room_id, team_id, round_id, base_points, bonus_points, max_points, graded_at)
  select
    tr.room_id,
    tr.team_id,
    tr.round_id,
    coalesce((
      select sum(a.score_awarded)
      from public.answers a
      where a.team_round_id = tr.id
        and a.grading_status <> 'pending'
    ), 0),
    0,
    coalesce((
      select sum(rq.max_points)
      from public.round_questions rq
      where rq.team_round_id = tr.id
    ), 0),
    case
      when tr.status in ('submitted', 'timeout', 'skipped')
       and not exists (
         select 1 from public.answers a
         where a.team_round_id = tr.id and a.grading_status = 'pending'
       )
      then now()
      else null
    end
  from public.team_rounds tr
  where tr.round_id = p_round_id
  on conflict (team_id, round_id) do update
    set base_points = excluded.base_points,
        bonus_points = excluded.bonus_points,
        max_points = excluded.max_points,
        graded_at = excluded.graded_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Read RPCs
-- ---------------------------------------------------------------------------
create or replace function public.get_room_state(p_room_code text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_is_staff boolean;
  v_participant public.participants%rowtype;
  v_team public.teams%rowtype;
  v_is_rep boolean := false;
  v_round public.rounds%rowtype;
  v_tr public.team_rounds%rowtype;
  v_has_q boolean := false;
  v_has_submitted boolean := false;
  v_teams jsonb := '[]'::jsonb;
  v_unassigned jsonb := '[]'::jsonb;
  v_progress jsonb := '{}'::jsonb;
  v_me jsonb := null;
  v_round_json jsonb := null;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_room from public.rooms where room_code = upper(btrim(p_room_code));
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  v_is_staff := public.is_staff_for_room(v_room.id);
  select * into v_participant
    from public.participants
   where room_id = v_room.id and auth_user_id = v_uid;

  if not v_is_staff and not found then raise exception 'FORBIDDEN'; end if;

  select * into v_round
    from public.rounds
   where room_id = v_room.id
   order by round_number desc limit 1;

  if v_participant.id is not null then
    select t.* into v_team
    from public.teams t
    join public.team_members tm on tm.team_id = t.id
    where tm.participant_id = v_participant.id;

    if v_team.id is not null then
      select tm.is_representative into v_is_rep
      from public.team_members tm
      where tm.team_id = v_team.id and tm.participant_id = v_participant.id;

      if v_round.id is not null then
        select * into v_tr
        from public.team_rounds
        where round_id = v_round.id and team_id = v_team.id;
      end if;
    end if;

    v_me := jsonb_build_object(
      'participant_id', v_participant.id,
      'display_name', v_participant.display_name,
      'team_id', v_team.id,
      'team_name', v_team.team_name,
      'is_representative', coalesce(v_is_rep, false)
    );
  end if;

  if v_round.id is not null and v_tr.id is not null then
    v_has_q := exists (select 1 from public.round_questions where team_round_id = v_tr.id);
    v_has_submitted := exists (select 1 from public.answers where team_round_id = v_tr.id);
  end if;

  if v_is_staff then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'name', t.team_name,
      'members', (select count(*) from public.team_members tm where tm.team_id = t.id),
      'members_list', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'participant_id', p.id,
          'display_name', p.display_name,
          'is_representative', tm.is_representative
        ) order by p.display_name), '[]'::jsonb)
        from public.team_members tm
        join public.participants p on p.id = tm.participant_id
        where tm.team_id = t.id
      ),
      'team_round_id', (
        select tr.id from public.team_rounds tr
        where v_round.id is not null and tr.round_id = v_round.id and tr.team_id = t.id
      ),
      'team_round_status', (
        select tr.status::text from public.team_rounds tr
        where v_round.id is not null and tr.round_id = v_round.id and tr.team_id = t.id
      ),
      'selected_level', (
        select tr.selected_level from public.team_rounds tr
        where v_round.id is not null and tr.round_id = v_round.id and tr.team_id = t.id
      )
    ) order by t.team_name), '[]'::jsonb)
    into v_teams
    from public.teams t
    where t.room_id = v_room.id;

    select coalesce(jsonb_agg(jsonb_build_object(
      'participant_id', p.id,
      'display_name', p.display_name
    ) order by p.display_name), '[]'::jsonb)
    into v_unassigned
    from public.participants p
    where p.room_id = v_room.id
      and not exists (select 1 from public.team_members tm where tm.participant_id = p.id);
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'name', t.team_name,
      'members', (select count(*) from public.team_members tm where tm.team_id = t.id)
    ) order by t.team_name), '[]'::jsonb)
    into v_teams
    from public.teams t
    where t.room_id = v_room.id;
  end if;

  if v_round.id is not null then
    select jsonb_build_object(
      'teams_total', count(*),
      'teams_terminal', count(*) filter (where status in ('submitted', 'timeout', 'skipped'))
    ) into v_progress
    from public.team_rounds where round_id = v_round.id;

    v_round_json := jsonb_build_object(
      'id', v_round.id,
      'number', v_round.round_number,
      'status', v_round.status,
      'ends_at', v_round.ends_at,
      'paused_at', v_round.paused_at,
      'team_round_id', v_tr.id,
      'selected_level', v_tr.selected_level,
      'team_round_status', v_tr.status,
      'has_question', v_has_q,
      'has_submitted', v_has_submitted
    );
  end if;

  return jsonb_build_object(
    'server_time', now(),
    'room', jsonb_build_object(
      'id', v_room.id, 'code', v_room.room_code, 'name', v_room.room_name,
      'status', v_room.status, 'max_teams', v_room.max_teams,
      'current_round_number', v_room.current_round_number,
      'duration_seconds', v_room.question_duration_seconds,
      'questions_per_round', v_room.questions_per_round,
      'expires_at', v_room.expires_at
    ),
    'me', v_me,
    'round', v_round_json,
    'teams', v_teams,
    'unassigned', case when v_is_staff then v_unassigned else null end,
    'progress', v_progress,
    'leaderboard', public.leaderboard_json(v_room.id)
  );
end;
$$;

create or replace function public.get_my_question(p_team_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_tr public.team_rounds%rowtype;
  v_round public.rounds%rowtype;
  v_questions jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_tr from public.team_rounds where id = p_team_round_id;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  if not (
    public.is_staff_for_room(v_tr.room_id)
    or exists (
      select 1 from public.team_members tm
      join public.participants p on p.id = tm.participant_id
      where tm.team_id = v_tr.team_id and p.auth_user_id = auth.uid()
    )
  ) then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = v_tr.round_id;
  if v_round.status not in ('answering', 'review', 'finished') then
    raise exception 'ROUND_NOT_ANSWERING';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'round_question_id', rq.id,
    'sequence', rq.sequence,
    'id', q.id,
    'text', q.question_text,
    'type', q.question_type,
    'difficulty_level', q.difficulty_level,
    'base_points', rq.max_points,
    'options', case
      when q.question_type = 'multiple_choice' then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label', o.option_label, 'text', o.option_text
        ) order by o.sort_order), '[]'::jsonb)
        from public.question_options o where o.question_id = q.id
      )
      when q.question_type = 'true_false' then jsonb_build_array(
        jsonb_build_object('label', 'true', 'text', 'Benar'),
        jsonb_build_object('label', 'false', 'text', 'Salah')
      )
      else '[]'::jsonb
    end
  ) order by rq.sequence), '[]'::jsonb)
  into v_questions
  from public.round_questions rq
  join public.questions q on q.id = rq.question_id
  where rq.team_round_id = p_team_round_id;

  if jsonb_array_length(v_questions) = 0 then
    raise exception 'ROUND_NOT_ANSWERING';
  end if;

  return jsonb_build_object(
    'team_round_id', v_tr.id,
    'round_id', v_tr.round_id,
    'question', v_questions->0,
    'questions', v_questions,
    'server_time', now(),
    'ends_at', v_round.ends_at
  );
end;
$$;

create or replace function public.get_review_round(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_is_staff boolean;
  v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_round from public.rounds where id = p_round_id;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  v_is_staff := public.is_staff_for_room(v_round.room_id);
  if not v_is_staff and not public.is_participant_of(v_round.room_id) then
    raise exception 'FORBIDDEN';
  end if;
  if v_round.status not in ('review', 'finished') then
    raise exception 'REVIEW_NOT_OPEN';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'team_id', t.id,
    'team_name', t.team_name,
    'level', tr.selected_level,
    'status', tr.status,
    'question', case when q1.id is null then null else jsonb_build_object(
      'id', q1.id, 'text', q1.question_text, 'type', q1.question_type,
      'max_points', rq1.max_points,
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label', o.option_label, 'text', o.option_text
        ) order by o.sort_order), '[]'::jsonb)
        from public.question_options o where o.question_id = q1.id
      )
    ) end,
    'answer', case when a1.id is null then null else jsonb_build_object(
      'id', a1.id, 'data', a1.answer_data, 'score', a1.score_awarded,
      'max_points', a1.max_points, 'grading_status', a1.grading_status,
      'is_correct', a1.is_correct, 'feedback', a1.feedback
    ) end,
    'key', case when q1.id is null then null else jsonb_build_object(
      'answer_data', k1.answer_data,
      'explanation', k1.explanation,
      'source_reference', k1.source_reference,
      'rubric', k1.rubric,
      'grading_notes', case when v_is_staff then k1.grading_notes else null end
    ) end,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'sequence', rq.sequence,
        'round_question_id', rq.id,
        'question', jsonb_build_object(
          'id', q.id, 'text', q.question_text, 'type', q.question_type,
          'max_points', rq.max_points,
          'options', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'label', o.option_label, 'text', o.option_text
            ) order by o.sort_order), '[]'::jsonb)
            from public.question_options o where o.question_id = q.id
          )
        ),
        'answer', case when a.id is null then null else jsonb_build_object(
          'id', a.id, 'data', a.answer_data, 'score', a.score_awarded,
          'max_points', a.max_points, 'grading_status', a.grading_status,
          'is_correct', a.is_correct, 'feedback', a.feedback
        ) end,
        'key', jsonb_build_object(
          'answer_data', k.answer_data,
          'explanation', k.explanation,
          'source_reference', k.source_reference,
          'rubric', k.rubric,
          'grading_notes', case when v_is_staff then k.grading_notes else null end
        )
      ) order by rq.sequence), '[]'::jsonb)
      from public.round_questions rq
      join public.questions q on q.id = rq.question_id
      left join public.answers a on a.round_question_id = rq.id
      left join public.question_answer_keys k on k.question_id = q.id
      where rq.team_round_id = tr.id
    )
  ) order by t.team_name), '[]'::jsonb)
  into v_rows
  from public.team_rounds tr
  join public.teams t on t.id = tr.team_id
  left join public.round_questions rq1 on rq1.team_round_id = tr.id and rq1.sequence = 1
  left join public.questions q1 on q1.id = rq1.question_id
  left join public.answers a1 on a1.round_question_id = rq1.id
  left join public.question_answer_keys k1 on k1.question_id = q1.id
  where tr.round_id = p_round_id;

  return jsonb_build_object(
    'round', jsonb_build_object(
      'id', v_round.id, 'number', v_round.round_number,
      'status', v_round.status, 'room_id', v_round.room_id
    ),
    'is_staff', v_is_staff,
    'teams', v_rows,
    'leaderboard', public.leaderboard_json(v_round.room_id),
    'server_time', now()
  );
end;
$$;

revoke all on function public.create_room(text, int, int, int) from public, anon;
revoke all on function public.update_room(uuid, text, int, int, int) from public, anon;
grant execute on function public.create_room(text, int, int, int) to authenticated;
grant execute on function public.update_room(uuid, text, int, int, int) to authenticated;
