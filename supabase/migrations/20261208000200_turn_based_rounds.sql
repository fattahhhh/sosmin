-- SOSMIN - Turn-based answering
-- 1. Adds rounds.active_team_round_id plus team_rounds.turn_order / turn_started_at.
-- 2. start_answering assigns a turn order and immediately opens the first turn.
-- 3. New open_turn / skip_turn RPCs let the moderator run one team at a time.
-- 4. submit_answer only accepts answers from the active team and closes the turn.
-- 5. open_review / finalize_expired_rounds time out only the active turn.
-- 6. get_room_state / get_my_question expose the active turn without leaking
--    another team's question to waiting participants.

-- ---------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------
alter table public.rounds
  add column if not exists active_team_round_id uuid;

alter table public.team_rounds
  add column if not exists turn_order int;

alter table public.team_rounds
  add column if not exists turn_started_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'rounds_active_team_round_fk'
  ) then
    alter table public.rounds
      add constraint rounds_active_team_round_fk
      foreign key (active_team_round_id)
      references public.team_rounds(id) on delete set null;
  end if;
end $$;

create index if not exists team_rounds_turn_order_idx
  on public.team_rounds (round_id, turn_order);

-- ---------------------------------------------------------------------------
-- 2. Start answering: assign turns, open the first one
-- ---------------------------------------------------------------------------
create or replace function public.start_answering(
  p_round_id uuid,
  p_force boolean default false
)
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
  v_first uuid;
  v_first_name text;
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

  -- Teams answer one by one. The order follows team creation so it is stable
  -- and announced before the first turn starts.
  with ordered as (
    select tr.id,
           row_number() over (order by t.created_at, t.team_name) as rn
    from public.team_rounds tr
    join public.teams t on t.id = tr.team_id
    where tr.round_id = p_round_id
      and tr.status = 'selecting'
      and tr.selected_level is not null
  )
  update public.team_rounds tr
     set turn_order = o.rn
    from ordered o
   where tr.id = o.id;

  select tr.id, t.team_name
    into v_first, v_first_name
  from public.team_rounds tr
  join public.teams t on t.id = tr.team_id
  where tr.round_id = p_round_id
    and tr.status = 'selecting'
    and tr.turn_order is not null
  order by tr.turn_order
  limit 1;

  if v_first is null then raise exception 'INVALID_TRANSITION'; end if;

  update public.rounds
     set status = 'answering',
         started_at = now(),
         ends_at = null,
         paused_at = null
   where id = p_round_id;

  update public.team_rounds
     set status = 'answering',
         turn_started_at = now()
   where id = v_first;

  update public.rounds
     set active_team_round_id = v_first,
         ends_at = now() + make_interval(secs => v_room.question_duration_seconds)
   where id = p_round_id;

  update public.rooms
     set status = 'active'
   where id = v_room.id and status = 'waiting';

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_room.id, auth.uid(), 'answering_started',
          jsonb_build_object(
            'round_id', p_round_id,
            'assigned', v_count,
            'active_team_round_id', v_first,
            'active_team_name', v_first_name
          ));

  return jsonb_build_object(
    'ok', true,
    'assigned', v_count,
    'active_team_round_id', v_first,
    'active_team_name', v_first_name
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Open / skip a turn
-- ---------------------------------------------------------------------------
create or replace function public.open_turn(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_room public.rooms%rowtype;
  v_next uuid;
  v_next_name text;
  v_ends_at timestamptz;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;
  if v_round.status <> 'answering' then raise exception 'INVALID_TRANSITION'; end if;

  select * into v_room from public.rooms where id = v_round.room_id for update;
  if v_room.status = 'paused' then raise exception 'ROOM_PAUSED'; end if;

  if v_round.active_team_round_id is not null then
    raise exception 'TURN_IN_PROGRESS';
  end if;

  select tr.id, t.team_name
    into v_next, v_next_name
  from public.team_rounds tr
  join public.teams t on t.id = tr.team_id
  where tr.round_id = p_round_id
    and tr.status = 'selecting'
    and tr.turn_order is not null
  order by tr.turn_order
  limit 1;

  if v_next is null then raise exception 'NO_PENDING_TEAMS'; end if;

  v_ends_at := now() + make_interval(secs => v_room.question_duration_seconds);

  update public.team_rounds
     set status = 'answering',
         turn_started_at = now()
   where id = v_next;

  update public.rounds
     set active_team_round_id = v_next,
         ends_at = v_ends_at
   where id = p_round_id;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_room.id, auth.uid(), 'turn_opened',
          jsonb_build_object('round_id', p_round_id, 'team_round_id', v_next));

  return jsonb_build_object(
    'ok', true,
    'team_round_id', v_next,
    'team_name', v_next_name,
    'ends_at', v_ends_at
  );
end;
$$;

create or replace function public.skip_turn(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;
  if v_round.status <> 'answering' then raise exception 'INVALID_TRANSITION'; end if;
  if v_round.active_team_round_id is null then raise exception 'NO_ACTIVE_TURN'; end if;

  update public.team_rounds
     set status = 'timeout'
   where id = v_round.active_team_round_id and status = 'answering';

  update public.rounds
     set active_team_round_id = null,
         ends_at = null
   where id = p_round_id;

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_round.room_id, auth.uid(), 'turn_skipped',
          jsonb_build_object('round_id', p_round_id, 'team_round_id', v_round.active_team_round_id));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Answer submission: only the active team may submit, then turn closes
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
  if v_round.status <> 'answering' then raise exception 'ROUND_NOT_ANSWERING'; end if;
  if v_round.active_team_round_id is distinct from v_tr.id then
    raise exception 'TURN_NOT_ACTIVE';
  end if;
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

  update public.rounds
     set active_team_round_id = null,
         ends_at = null
   where id = v_round.id;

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

-- ---------------------------------------------------------------------------
-- 5. Round transitions / scheduled maintenance
-- ---------------------------------------------------------------------------
create or replace function public.open_review(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;
  if v_round.status <> 'answering' then raise exception 'INVALID_TRANSITION'; end if;

  update public.team_rounds
     set status = 'timeout'
   where round_id = p_round_id and status in ('selecting', 'answering');

  update public.rounds
     set status = 'review',
         review_started_at = now(),
         active_team_round_id = null,
         ends_at = null
   where id = p_round_id;

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_round.room_id, auth.uid(), 'review_opened',
          jsonb_build_object('round_id', p_round_id));

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.pause_room(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_count int;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'active' then raise exception 'INVALID_TRANSITION'; end if;

  update public.rounds
     set paused_at = now()
   where id = (select id from public.rounds
               where room_id = p_room_id and status in ('selecting', 'answering')
               order by round_number desc limit 1)
     and paused_at is null
     and (
       status = 'selecting'
       or (status = 'answering' and active_team_round_id is null)
       or (ends_at is not null and ends_at > now())
     );
  get diagnostics v_count = row_count;

  if v_count = 0 then raise exception 'INVALID_TRANSITION'; end if;

  update public.rooms set status = 'paused' where id = p_room_id;
  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'room_paused', '{}'::jsonb);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.finalize_expired_rounds()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_count int := 0;
begin
  for r in
    select ro.id, ro.active_team_round_id
    from public.rounds ro
    join public.rooms rm on rm.id = ro.room_id
    where ro.status = 'answering'
      and ro.paused_at is null
      and ro.ends_at is not null
      and ro.ends_at <= now()
      and rm.status = 'active'
    for update of ro skip locked
  loop
    if r.active_team_round_id is not null then
      -- Only the team whose turn expired loses its chance; the round stays
      -- open so the moderator can open the next team's turn.
      update public.team_rounds
         set status = 'timeout'
       where id = r.active_team_round_id and status in ('answering', 'selecting');

      update public.rounds
         set active_team_round_id = null,
             ends_at = null
       where id = r.id;
    else
      -- Legacy rounds without a turn never reach this branch in normal use,
      -- but keeping the fallback prevents them from getting stuck.
      update public.team_rounds
         set status = 'timeout'
       where round_id = r.id and status in ('selecting', 'answering');

      update public.rounds
         set status = 'review',
             review_started_at = now(),
             ends_at = null
       where id = r.id;
    end if;

    perform public.recalculate_round_scores(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Read RPCs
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
  v_active_team_round_id uuid;
  v_active_team_id uuid;
  v_active_team_name text;
  v_is_my_turn boolean := false;
  v_turn_total int := 0;
  v_turns_done int := 0;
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

  if v_round.id is not null then
    v_active_team_round_id := v_round.active_team_round_id;
  end if;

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

  if v_active_team_round_id is not null then
    select tr.team_id, t.team_name
      into v_active_team_id, v_active_team_name
    from public.team_rounds tr
    join public.teams t on t.id = tr.team_id
    where tr.id = v_active_team_round_id;
  end if;

  v_is_my_turn := v_tr.id is not null
    and v_active_team_round_id is not null
    and v_tr.id = v_active_team_round_id;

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
      ),
      'turn_order', (
        select tr.turn_order from public.team_rounds tr
        where v_round.id is not null and tr.round_id = v_round.id and tr.team_id = t.id
      ),
      'is_active_turn', (
        select coalesce(tr.id = v_active_team_round_id, false)
        from public.team_rounds tr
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
    select
      count(*) filter (where turn_order is not null),
      count(*) filter (where turn_order is not null and status in ('submitted', 'timeout', 'skipped'))
    into v_turn_total, v_turns_done
    from public.team_rounds where round_id = v_round.id;
  end if;

  if v_round.id is not null then
    select jsonb_build_object(
      'teams_total', count(*),
      'teams_terminal', count(*) filter (where status in ('submitted', 'timeout', 'skipped')),
      'turns_total', count(*) filter (where turn_order is not null),
      'turns_done', count(*) filter (where turn_order is not null and status in ('submitted', 'timeout', 'skipped'))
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
      'has_submitted', v_has_submitted,
      'active_team_round_id', v_active_team_round_id,
      'active_team_id', v_active_team_id,
      'active_team_name', v_active_team_name,
      'is_my_turn', v_is_my_turn,
      'turn_order', v_tr.turn_order,
      'turn_total', v_turn_total,
      'turns_done', v_turns_done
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

  if v_round.status = 'answering'
     and not public.is_staff_for_room(v_tr.room_id)
     and v_round.active_team_round_id is distinct from v_tr.id then
    raise exception 'TURN_NOT_ACTIVE';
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

-- ---------------------------------------------------------------------------
-- 7. Permissions + schema cache
-- ---------------------------------------------------------------------------
revoke all on function public.open_turn(uuid) from public, anon;
revoke all on function public.skip_turn(uuid) from public, anon;
grant execute on function public.open_turn(uuid) to authenticated;
grant execute on function public.skip_turn(uuid) to authenticated;

notify pgrst, 'reload schema';
