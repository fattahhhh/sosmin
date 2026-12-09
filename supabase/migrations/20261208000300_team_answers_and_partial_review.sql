-- SOSMIN - All team members answer + per-team review
-- 1. answers accepts one submission per member per round question.
-- 2. submit_answer lets every team member answer; the turn closes once all
--    members of the active team have submitted (or the timer runs out).
-- 3. Team score = average of all member scores, so every answer counts while
--    the leaderboard max stays comparable across teams of different sizes.
-- 4. open_review can target a single finished team, letting the moderator
--    discuss one team's question while the other teams keep playing.
-- 5. get_review_round returns every member answer and hides partial reviews
--    from teams that are not allowed to see them yet.

-- ---------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------
alter table public.team_rounds
  add column if not exists review_opened_at timestamptz;

drop index if exists public.answers_round_question_uq;

create unique index if not exists answers_round_question_participant_uq
  on public.answers (round_question_id, submitted_by)
  where round_question_id is not null and submitted_by is not null;

create index if not exists answers_submitted_by_idx
  on public.answers (submitted_by);

-- ---------------------------------------------------------------------------
-- 2. Answer submission: every member answers, team closes when all have sent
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
  v_member_total int := 0;
  v_submitted_members int := 0;
  v_team_complete boolean := false;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_answer_data is null then raise exception 'INVALID_ANSWER'; end if;
  if pg_column_size(p_answer_data) > 65536 then raise exception 'INVALID_ANSWER'; end if;

  select * into v_tr from public.team_rounds where id = p_team_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  -- Every member of the team may answer, not just the representative.
  select tm.participant_id into v_pid
  from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  where tm.team_id = v_tr.team_id
    and p.auth_user_id = auth.uid()
  limit 1;

  if v_pid is null then raise exception 'NOT_TEAM_MEMBER'; end if;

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
  if exists (
    select 1 from public.answers
    where team_round_id = v_tr.id and submitted_by = v_pid
  ) then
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

  select count(*) into v_member_total
  from public.team_members
  where team_id = v_tr.team_id;

  select count(distinct a.submitted_by) into v_submitted_members
  from public.answers a
  join public.team_members tm on tm.participant_id = a.submitted_by
  where a.team_round_id = v_tr.id
    and tm.team_id = v_tr.team_id;

  if v_submitted_members >= greatest(v_member_total, 1) then
    update public.team_rounds
       set status = 'submitted', submitted_at = coalesce(submitted_at, now())
     where id = v_tr.id;

    update public.rounds
       set active_team_round_id = null,
           ends_at = null
     where id = v_round.id;

    v_team_complete := true;
  end if;

  perform public.recalculate_round_scores(v_tr.round_id);

  insert into public.room_events (room_id, actor_participant_id, event_type, payload)
  values (v_tr.room_id, v_pid, 'answer_submitted',
          jsonb_build_object(
            'team_round_id', v_tr.id,
            'count', v_submitted_count,
            'submitted_members', v_submitted_members,
            'member_total', v_member_total,
            'team_complete', v_team_complete
          ));

  return jsonb_build_object(
    'ok', true,
    'answer_id', v_answer_id,
    'grading_status', case when v_has_pending then 'pending' else 'auto_graded' end,
    'score', case when v_has_pending then null else v_total_score end,
    'max_points', v_total_max,
    'team_complete', v_team_complete,
    'submitted_members', v_submitted_members,
    'member_total', v_member_total
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Scoring: the team score is the average across all team members
-- ---------------------------------------------------------------------------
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
    coalesce(round(
      coalesce((
        select sum(a.score_awarded)
        from public.answers a
        where a.team_round_id = tr.id
          and a.grading_status <> 'pending'
      ), 0)::numeric
      / greatest((
        select count(*) from public.team_members tm where tm.team_id = tr.team_id
      ), 1)
    ), 0)::int,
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
-- 4. Review: whole round or a single finished team
-- ---------------------------------------------------------------------------
drop function if exists public.open_review(uuid);

create or replace function public.open_review(
  p_round_id uuid,
  p_team_round_id uuid default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_tr public.team_rounds%rowtype;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;

  if p_team_round_id is not null then
    select * into v_tr
    from public.team_rounds
    where id = p_team_round_id and round_id = p_round_id
    for update;
    if not found then raise exception 'TEAM_NOT_FOUND'; end if;
    if v_round.status not in ('answering', 'review') then
      raise exception 'INVALID_TRANSITION';
    end if;
    if v_tr.status not in ('submitted', 'timeout', 'skipped') then
      raise exception 'INVALID_TRANSITION';
    end if;

    update public.team_rounds
       set review_opened_at = coalesce(review_opened_at, now())
     where id = p_team_round_id;

    perform public.recalculate_round_scores(p_round_id);

    insert into public.room_events (room_id, actor_profile_id, event_type, payload)
    values (v_round.room_id, auth.uid(), 'team_review_opened',
            jsonb_build_object(
              'round_id', p_round_id,
              'team_round_id', p_team_round_id
            ));

    return jsonb_build_object(
      'ok', true,
      'scope', 'team',
      'team_round_id', p_team_round_id
    );
  end if;

  if v_round.status <> 'answering' then raise exception 'INVALID_TRANSITION'; end if;

  update public.team_rounds
     set status = 'timeout'
   where round_id = p_round_id and status in ('selecting', 'answering');

  update public.team_rounds
     set review_opened_at = coalesce(review_opened_at, now())
   where round_id = p_round_id and review_opened_at is null;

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

  return jsonb_build_object('ok', true, 'scope', 'round');
end;
$$;

revoke all on function public.open_review(uuid, uuid) from public, anon;
grant execute on function public.open_review(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Grading is allowed once a team's review is open, even mid-round
-- ---------------------------------------------------------------------------
create or replace function public.grade_answer(
  p_answer_id uuid,
  p_score int,
  p_feedback text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_answer public.answers%rowtype;
  v_tr public.team_rounds%rowtype;
  v_round public.rounds%rowtype;
  v_old int;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;

  select * into v_answer from public.answers where id = p_answer_id for update;
  if not found then raise exception 'ANSWER_NOT_FOUND'; end if;
  select * into v_tr from public.team_rounds where id = v_answer.team_round_id;
  if not public.is_staff_for_room(v_tr.room_id) then raise exception 'FORBIDDEN'; end if;

  select * into v_round from public.rounds where id = v_tr.round_id for update;
  if v_round.status not in ('review', 'finished') and v_tr.review_opened_at is null then
    raise exception 'INVALID_TRANSITION';
  end if;
  if p_score < 0 or p_score > v_answer.max_points then raise exception 'SCORE_OUT_OF_RANGE'; end if;

  v_old := v_answer.score_awarded;

  update public.answers
     set score_awarded = p_score,
         grading_status = 'manually_graded',
         feedback = p_feedback,
         graded_by = auth.uid(),
         graded_at = now()
   where id = p_answer_id;

  perform public.recalculate_round_scores(v_tr.round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_tr.room_id, auth.uid(), 'answer_graded',
          jsonb_build_object('answer_id', p_answer_id, 'old', v_old, 'new', p_score));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Room state: per-member submission + per-team review flags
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
  v_my_submitted boolean := false;
  v_team_submitted_members int := 0;
  v_team_member_total int := 0;
  v_team_review_opened boolean := false;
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

    select count(*) into v_team_member_total
    from public.team_members
    where team_id = v_tr.team_id;

    select count(distinct a.submitted_by) into v_team_submitted_members
    from public.answers a
    join public.team_members tm on tm.participant_id = a.submitted_by
    where a.team_round_id = v_tr.id
      and tm.team_id = v_tr.team_id;

    v_my_submitted := v_participant.id is not null and exists (
      select 1 from public.answers
      where team_round_id = v_tr.id and submitted_by = v_participant.id
    );
    v_team_review_opened := v_tr.review_opened_at is not null;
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
      ),
      'submitted_members', (
        select count(distinct a.submitted_by)
        from public.answers a
        join public.team_rounds tr2 on tr2.id = a.team_round_id
        join public.team_members tm2
          on tm2.participant_id = a.submitted_by and tm2.team_id = t.id
        where tr2.round_id = v_round.id and tr2.team_id = t.id
      ),
      'review_opened', coalesce((
        select tr3.review_opened_at is not null
        from public.team_rounds tr3
        where v_round.id is not null and tr3.round_id = v_round.id and tr3.team_id = t.id
      ), false)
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
      'has_submitted', v_my_submitted,
      'team_submitted_members', v_team_submitted_members,
      'team_member_total', v_team_member_total,
      'team_all_submitted', v_team_member_total > 0
        and v_team_submitted_members >= v_team_member_total,
      'team_review_opened', v_team_review_opened,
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

-- ---------------------------------------------------------------------------
-- 7. Review payload: every member answer, filtered for partial reviews
-- ---------------------------------------------------------------------------
create or replace function public.get_review_round(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_is_staff boolean;
  v_my_team_id uuid;
  v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_round from public.rounds where id = p_round_id;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  v_is_staff := public.is_staff_for_room(v_round.room_id);

  select t.id into v_my_team_id
  from public.teams t
  join public.team_members tm on tm.team_id = t.id
  join public.participants p on p.id = tm.participant_id
  where t.room_id = v_round.room_id
    and p.auth_user_id = auth.uid()
  limit 1;

  if not v_is_staff and v_my_team_id is null then raise exception 'FORBIDDEN'; end if;
  if v_round.status not in ('answering', 'review', 'finished') then
    raise exception 'REVIEW_NOT_OPEN';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'team_id', t.id,
    'team_name', t.team_name,
    'level', tr.selected_level,
    'status', tr.status,
    'review_opened', tr.review_opened_at is not null,
    'member_count', (
      select count(*) from public.team_members tm where tm.team_id = t.id
    ),
    'score', (
      select s.total_points from public.scores s
      where s.team_id = t.id and s.round_id = p_round_id
    ),
    'max_points', (
      select s.max_points from public.scores s
      where s.team_id = t.id and s.round_id = p_round_id
    ),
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
    'answer', (
      select jsonb_build_object(
        'id', a1.id, 'data', a1.answer_data, 'score', a1.score_awarded,
        'max_points', a1.max_points, 'grading_status', a1.grading_status,
        'is_correct', a1.is_correct, 'feedback', a1.feedback
      )
      from public.answers a1
      where a1.round_question_id = rq1.id
      order by a1.submitted_at
      limit 1
    ),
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
        'answers', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', a.id,
            'participant_id', p.id,
            'participant_name', p.display_name,
            'data', a.answer_data,
            'score', a.score_awarded,
            'max_points', a.max_points,
            'grading_status', a.grading_status,
            'is_correct', a.is_correct,
            'feedback', a.feedback
          ) order by p.display_name), '[]'::jsonb)
          from public.answers a
          join public.participants p on p.id = a.submitted_by
          where a.round_question_id = rq.id
        ),
        'answer', (
          select jsonb_build_object(
            'id', a.id, 'data', a.answer_data, 'score', a.score_awarded,
            'max_points', a.max_points, 'grading_status', a.grading_status,
            'is_correct', a.is_correct, 'feedback', a.feedback
          )
          from public.answers a
          where a.round_question_id = rq.id
          order by a.submitted_at
          limit 1
        ),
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
      left join public.question_answer_keys k on k.question_id = q.id
      where rq.team_round_id = tr.id
    )
  ) order by coalesce(tr.turn_order, 999), t.team_name), '[]'::jsonb)
  into v_rows
  from public.team_rounds tr
  join public.teams t on t.id = tr.team_id
  left join public.round_questions rq1 on rq1.team_round_id = tr.id and rq1.sequence = 1
  left join public.questions q1 on q1.id = rq1.question_id
  left join public.question_answer_keys k1 on k1.question_id = q1.id
  where tr.round_id = p_round_id
    and (
      v_round.status in ('review', 'finished')
      or (
        tr.review_opened_at is not null
        and (v_is_staff or tr.team_id = v_my_team_id)
      )
    );

  if not v_is_staff and v_rows = '[]'::jsonb then
    raise exception 'REVIEW_NOT_OPEN';
  end if;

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

notify pgrst, 'reload schema';
