-- =============================================================================
-- SOSMIN — 02. RPC functions (SECURITY DEFINER)
-- Naming: SQL uses snake_case; the UI maps human labels like "join-room".
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Utilities
-- ---------------------------------------------------------------------------
create or replace function public.generate_room_code()
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;

create or replace function public.leaderboard_json(p_room_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(row_json order by (row_json->>'total_points')::int desc, row_json->>'team_name'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'team_id', t.id,
      'team_name', t.team_name,
      'total_points', coalesce(sum(s.total_points), 0)::int,
      'max_points', coalesce(sum(s.max_points), 0)::int,
      'is_final', coalesce(bool_and(s.graded_at is not null), true)
    ) as row_json
    from public.teams t
    left join public.scores s on s.team_id = t.id and s.room_id = t.room_id
    where t.room_id = p_room_id
    group by t.id, t.team_name
  ) q;
$$;

-- ---------------------------------------------------------------------------
-- Room + lobby
-- ---------------------------------------------------------------------------
create or replace function public.create_room(
  p_name text,
  p_max_teams int default 8,
  p_duration int default 60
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
  if p_duration not between 10 and 3600 then raise exception 'INVALID_TRANSITION'; end if;

  for i in 1..5 loop
    v_code := public.generate_room_code();
    begin
      insert into public.rooms (room_code, room_name, host_id, max_teams, question_duration_seconds)
      values (v_code, btrim(p_name), v_uid, p_max_teams, p_duration)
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

create or replace function public.update_room(
  p_room_id uuid,
  p_name text,
  p_max_teams int,
  p_duration int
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
  if p_duration not between 10 and 3600 then raise exception 'INVALID_TRANSITION'; end if;

  update public.rooms
     set room_name = btrim(p_name),
         max_teams = p_max_teams,
         question_duration_seconds = p_duration
   where id = p_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.create_team(p_room_id uuid, p_name text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_count int;
  v_id uuid;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'waiting' then raise exception 'INVALID_TRANSITION'; end if;
  if length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'INVALID_TRANSITION'; end if;

  select count(*) into v_count from public.teams where room_id = p_room_id;
  if v_count >= v_room.max_teams then raise exception 'ROOM_FULL'; end if;

  begin
    insert into public.teams (room_id, team_name)
    values (p_room_id, btrim(p_name))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'NAME_TAKEN';
  end;

  return jsonb_build_object('ok', true, 'team_id', v_id);
end;
$$;

create or replace function public.delete_team(p_team_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_team public.teams%rowtype;
begin
  select * into v_team from public.teams where id = p_team_id;
  if not found then raise exception 'TEAM_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_team.room_id) then raise exception 'FORBIDDEN'; end if;
  if (select status from public.rooms where id = v_team.room_id) <> 'waiting' then
    raise exception 'INVALID_TRANSITION';
  end if;
  if exists (select 1 from public.team_members where team_id = p_team_id) then
    raise exception 'INVALID_TRANSITION';
  end if;

  delete from public.teams where id = p_team_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_team_member(p_team_id uuid, p_participant_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_team public.teams%rowtype;
begin
  select * into v_team from public.teams where id = p_team_id;
  if not found then raise exception 'TEAM_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_team.room_id) then raise exception 'FORBIDDEN'; end if;
  if (select status from public.rooms where id = v_team.room_id) <> 'waiting' then
    raise exception 'INVALID_TRANSITION';
  end if;

  delete from public.team_members
   where team_id = p_team_id and participant_id = p_participant_id;

  -- Keep every non-empty team with a representative.
  if not exists (
    select 1 from public.team_members
    where team_id = p_team_id and is_representative
  ) then
    update public.team_members
       set is_representative = true
     where id = (
       select id from public.team_members
       where team_id = p_team_id
       order by joined_at, id
       limit 1
     );
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.assign_team(
  p_room_id uuid,
  p_participant_id uuid,
  p_team_id uuid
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
  if not exists (select 1 from public.participants where id = p_participant_id and room_id = p_room_id) then
    raise exception 'NOT_TEAM_MEMBER';
  end if;
  if not exists (select 1 from public.teams where id = p_team_id and room_id = p_room_id) then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  begin
    insert into public.team_members (room_id, team_id, participant_id)
    values (p_room_id, p_team_id, p_participant_id);
  exception when unique_violation then
    raise exception 'INVALID_TRANSITION';
  end;

  -- First member of a team becomes its representative automatically.
  if not exists (
    select 1 from public.team_members
    where team_id = p_team_id and is_representative
  ) then
    update public.team_members
       set is_representative = true
     where team_id = p_team_id and participant_id = p_participant_id;
  end if;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'team_assigned',
          jsonb_build_object('participant_id', p_participant_id, 'team_id', p_team_id));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Participant join + session
-- ---------------------------------------------------------------------------
create or replace function public.join_room(
  p_code text,
  p_display_name text,
  p_session_token text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_participant public.participants%rowtype;
  v_name text;
  v_hash text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  v_name := btrim(regexp_replace(coalesce(p_display_name, ''), '[[:cntrl:]]', '', 'g'));
  v_name := btrim(regexp_replace(v_name, '\s+', ' ', 'g'));
  if v_name = '' then raise exception 'NAME_INVALID'; end if;

  select * into v_room from public.rooms where room_code = upper(btrim(p_code));
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.expires_at <= now() then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_participant
    from public.participants
   where room_id = v_room.id and auth_user_id = v_uid;

  if found then
    update public.participants
       set last_seen_at = now(), is_connected = true
     where id = v_participant.id;
    return jsonb_build_object(
      'ok', true, 'existing', true,
      'participant_id', v_participant.id,
      'room_id', v_room.id, 'room_code', v_room.room_code,
      'display_name', v_participant.display_name);
  end if;

  if v_room.status <> 'waiting' then raise exception 'ROOM_NOT_WAITING'; end if;

  begin
    insert into public.participants (room_id, auth_user_id, display_name, is_connected)
    values (v_room.id, v_uid, v_name, true)
    returning * into v_participant;
  exception when unique_violation then
    select * into v_participant
      from public.participants
     where room_id = v_room.id and auth_user_id = v_uid;
    if not found then
      raise exception 'NAME_TAKEN';
    end if;
    return jsonb_build_object(
      'ok', true, 'existing', true,
      'participant_id', v_participant.id,
      'room_id', v_room.id, 'room_code', v_room.room_code,
      'display_name', v_participant.display_name);
  end;

  v_hash := encode(extensions.digest(p_session_token, 'sha256'), 'hex');
  insert into public.participant_sessions (participant_id, token_hash)
  values (v_participant.id, v_hash)
  on conflict (participant_id) do update
    set token_hash = excluded.token_hash, last_seen_at = now();

  insert into public.room_events (room_id, actor_participant_id, event_type, payload)
  values (v_room.id, v_participant.id, 'participant_joined',
          jsonb_build_object('name', v_name));

  return jsonb_build_object(
    'ok', true, 'existing', false,
    'participant_id', v_participant.id,
    'room_id', v_room.id, 'room_code', v_room.room_code,
    'display_name', v_participant.display_name);
end;
$$;

create or replace function public.touch_session(p_participant_id uuid, p_session_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_participant public.participants%rowtype;
  v_hash text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_participant from public.participants where id = p_participant_id;
  if not found then raise exception 'PARTICIPANT_NOT_FOUND'; end if;
  if v_participant.auth_user_id is distinct from auth.uid() then raise exception 'FORBIDDEN'; end if;

  v_hash := encode(extensions.digest(p_session_token, 'sha256'), 'hex');
  if not exists (
    select 1 from public.participant_sessions
    where participant_id = p_participant_id and token_hash = v_hash
  ) then
    raise exception 'FORBIDDEN';
  end if;

  update public.participants
     set last_seen_at = now(), is_connected = true
   where id = p_participant_id;
  update public.participant_sessions
     set last_seen_at = now()
   where participant_id = p_participant_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Representative
-- ---------------------------------------------------------------------------
create or replace function public.set_representative(p_team_id uuid, p_participant_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_team public.teams%rowtype;
  v_round public.rounds%rowtype;
  v_team_round public.team_rounds%rowtype;
begin
  select * into v_team from public.teams where id = p_team_id;
  if not found then raise exception 'TEAM_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_team.room_id) then raise exception 'FORBIDDEN'; end if;
  if not exists (
    select 1 from public.team_members
    where team_id = p_team_id and participant_id = p_participant_id
  ) then raise exception 'NOT_TEAM_MEMBER'; end if;

  select * into v_round from public.rounds
   where room_id = v_team.room_id
   order by round_number desc limit 1;

  if found then
    select * into v_team_round from public.team_rounds
     where round_id = v_round.id and team_id = p_team_id;
    if found and v_round.status = 'answering'
       and exists (select 1 from public.answers where team_round_id = v_team_round.id) then
      raise exception 'INVALID_TRANSITION';
    end if;
  end if;

  update public.team_members set is_representative = false where team_id = p_team_id;
  update public.team_members
     set is_representative = true
   where team_id = p_team_id and participant_id = p_participant_id;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_team.room_id, auth.uid(), 'representative_changed',
          jsonb_build_object('team_id', p_team_id, 'participant_id', p_participant_id));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Round lifecycle
-- ---------------------------------------------------------------------------
create or replace function public.start_round(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_round_id uuid;
  v_number int;
  v_teams int;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status = 'finished' then raise exception 'INVALID_TRANSITION'; end if;
  if v_room.status = 'paused' then raise exception 'ROOM_PAUSED'; end if;
  if v_room.status not in ('waiting', 'active') then raise exception 'INVALID_TRANSITION'; end if;
  if exists (
    select 1 from public.rounds
    where room_id = p_room_id and status in ('selecting', 'answering')
  ) then raise exception 'INVALID_TRANSITION'; end if;

  select count(*) into v_teams from public.teams where room_id = p_room_id;
  if v_teams = 0 then raise exception 'INVALID_TRANSITION'; end if;

  v_number := v_room.current_round_number + 1;

  insert into public.rounds (room_id, round_number, status, selection_started_at)
  values (p_room_id, v_number, 'selecting', now())
  returning id into v_round_id;

  insert into public.team_rounds (room_id, round_id, team_id, status)
  select p_room_id, v_round_id, t.id, 'selecting'
  from public.teams t where t.room_id = p_room_id;

  update public.rooms
     set current_round_number = v_number,
         status = case when status = 'waiting' then 'active' else status end
   where id = p_room_id;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'round_started',
          jsonb_build_object('round_id', v_round_id, 'number', v_number));

  return jsonb_build_object('ok', true, 'round_id', v_round_id, 'round_number', v_number);
end;
$$;

create or replace function public.select_difficulty(p_team_round_id uuid, p_level int)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_tr public.team_rounds%rowtype;
  v_round public.rounds%rowtype;
  v_room public.rooms%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_level not between 1 and 4 then raise exception 'INVALID_LEVEL'; end if;

  select * into v_tr from public.team_rounds where id = p_team_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;

  if not exists (
    select 1 from public.team_members tm
    join public.participants p on p.id = tm.participant_id
    where tm.team_id = v_tr.team_id and p.auth_user_id = auth.uid()
  ) then raise exception 'NOT_TEAM_MEMBER'; end if;

  select * into v_round from public.rounds where id = v_tr.round_id;
  select * into v_room from public.rooms where id = v_tr.room_id;

  if v_room.status = 'paused' then raise exception 'ROOM_PAUSED'; end if;
  if v_round.status <> 'selecting' or v_tr.status <> 'selecting' then
    raise exception 'ROUND_NOT_SELECTING';
  end if;

  update public.team_rounds
     set selected_level = p_level, selected_at = now()
   where id = p_team_round_id;

  insert into public.room_events (room_id, actor_participant_id, event_type, payload)
  values (v_tr.room_id, public.my_participant_id(v_tr.room_id), 'difficulty_selected',
          jsonb_build_object('team_id', v_tr.team_id, 'level', p_level));

  return jsonb_build_object('ok', true, 'level', p_level);
end;
$$;

-- ---------------------------------------------------------------------------
-- Question distribution (exact bipartite matching per level)
-- ---------------------------------------------------------------------------
create or replace function public.kuhn_try(p_team uuid, p_visited uuid[])
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_q uuid;
  v_other uuid;
begin
  for v_q in
    select ap.question_id
    from pg_temp.allowed_pairs ap
    where ap.team_round_id = p_team
    order by random()
  loop
    if v_q = any(p_visited) then
      continue;
    end if;
    p_visited := array_append(p_visited, v_q);

    select m.team_round_id into v_other
      from pg_temp.matching m
     where m.question_id = v_q;

    if v_other is null then
      insert into pg_temp.matching (team_round_id, question_id)
      values (p_team, v_q)
      on conflict (team_round_id) do update set question_id = excluded.question_id;
      return true;
    end if;

    if public.kuhn_try(v_other, p_visited) then
      insert into pg_temp.matching (team_round_id, question_id)
      values (p_team, v_q)
      on conflict (team_round_id) do update set question_id = excluded.question_id;
      return true;
    end if;
  end loop;
  return false;
end;
$$;

create or replace function public.distribute_for_level(p_round_id uuid, p_level int)
returns table(team_round_id uuid, question_id uuid)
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

  for v_level in 1..4 loop
    for v_pair in
      select * from public.distribute_for_level(p_round_id, v_level) d
    loop
      insert into public.round_questions (round_id, team_round_id, question_id, sequence, max_points)
      select p_round_id, v_pair.team_round_id, v_pair.question_id, 1, q.base_points
      from public.questions q where q.id = v_pair.question_id;

      insert into public.team_question_history (room_id, team_id, round_id, question_id)
      select v_room.id, tr.team_id, p_round_id, v_pair.question_id
      from public.team_rounds tr where tr.id = v_pair.team_round_id;

      v_count := v_count + 1;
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
     set status = 'review', review_started_at = now()
   where id = p_round_id;

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_round.room_id, auth.uid(), 'review_opened',
          jsonb_build_object('round_id', p_round_id));

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.submit_answer(p_team_round_id uuid, p_answer_data jsonb)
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
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_answer_data is null then raise exception 'INVALID_ANSWER'; end if;
  if pg_column_size(p_answer_data) > 16384 then raise exception 'INVALID_ANSWER'; end if;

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

  select * into v_rq from public.round_questions
   where team_round_id = v_tr.id and sequence = 1;
  if not found then raise exception 'ROUND_NOT_ANSWERING'; end if;

  select * into v_q from public.questions where id = v_rq.question_id;
  select answer_data into v_key from public.question_answer_keys where question_id = v_q.id;
  if v_key is null then raise exception 'QUESTION_KEY_MISSING'; end if;

  if v_q.question_type = 'multiple_choice' then
    v_label := upper(btrim(coalesce(p_answer_data->>'option_label', '')));
    if v_label = '' then raise exception 'INVALID_ANSWER'; end if;
    if not exists (
      select 1 from public.question_options
      where question_id = v_q.id and upper(option_label) = v_label
    ) then raise exception 'INVALID_ANSWER'; end if;
    v_is_correct := v_label = upper(btrim(coalesce(v_key->>'option_label', '')));
    v_score := case when v_is_correct then v_rq.max_points else 0 end;
    v_status := 'auto_graded';
  elsif v_q.question_type = 'true_false' then
    if jsonb_typeof(p_answer_data->'value') is distinct from 'boolean' then
      raise exception 'INVALID_ANSWER';
    end if;
    v_is_correct := (p_answer_data->>'value')::boolean = (v_key->>'value')::boolean;
    v_score := case when v_is_correct then v_rq.max_points else 0 end;
    v_status := 'auto_graded';
  else
    if coalesce(length(btrim(p_answer_data->>'text')), 0) = 0 then
      raise exception 'INVALID_ANSWER';
    end if;
    v_max_length := case when v_q.question_type = 'essay' then 5000 else 10000 end;
    if length(p_answer_data->>'text') > v_max_length then
      raise exception 'INVALID_ANSWER';
    end if;
  end if;

  insert into public.answers (
    team_round_id, submitted_by, answer_data, max_points,
    is_correct, score_awarded, grading_status, submitted_at, graded_at
  ) values (
    v_tr.id, v_pid, p_answer_data, v_rq.max_points,
    v_is_correct, v_score, v_status, now(),
    case when v_status <> 'pending' then now() else null end
  ) returning id into v_answer_id;

  update public.team_rounds
     set status = 'submitted', submitted_at = now()
   where id = v_tr.id;

  perform public.recalculate_round_scores(v_tr.round_id);

  insert into public.room_events (room_id, actor_participant_id, event_type, payload)
  values (v_tr.room_id, v_pid, 'answer_submitted',
          jsonb_build_object('team_round_id', v_tr.id, 'answer_id', v_answer_id,
                             'grading_status', v_status));

  return jsonb_build_object(
    'ok', true, 'answer_id', v_answer_id,
    'grading_status', v_status, 'score', v_score,
    'max_points', v_rq.max_points);
end;
$$;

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
  if v_round.status <> 'review' then raise exception 'INVALID_TRANSITION'; end if;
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

create or replace function public.finish_round(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_pending int;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND'; end if;
  if not public.is_staff_for_room(v_round.room_id) then raise exception 'FORBIDDEN'; end if;
  if v_round.status <> 'review' then raise exception 'INVALID_TRANSITION'; end if;

  select count(*) into v_pending
  from public.answers a
  join public.team_rounds tr on tr.id = a.team_round_id
  where tr.round_id = p_round_id and a.grading_status = 'pending';

  if v_pending > 0 then raise exception 'PENDING_GRADING'; end if;

  update public.rounds
     set status = 'finished',
         finished_at = now(),
         paused_at = null
   where id = p_round_id;

  perform public.recalculate_round_scores(p_round_id);

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (v_round.room_id, auth.uid(), 'round_finished',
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
     and (status = 'selecting' or (ends_at is not null and ends_at > now()));
  get diagnostics v_count = row_count;

  if v_count = 0 then raise exception 'INVALID_TRANSITION'; end if;

  update public.rooms set status = 'paused' where id = p_room_id;
  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'room_paused', '{}'::jsonb);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.resume_room(p_room_id uuid)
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
  if v_room.status <> 'paused' then raise exception 'INVALID_TRANSITION'; end if;

  update public.rounds
     set total_paused_ms = total_paused_ms
           + (extract(epoch from (now() - paused_at)) * 1000)::bigint,
         ends_at = case when ends_at is null then null
                        else ends_at + (now() - paused_at) end,
         paused_at = null
   where room_id = p_room_id and paused_at is not null;
  get diagnostics v_count = row_count;

  if v_count = 0 then raise exception 'INVALID_TRANSITION'; end if;

  update public.rooms set status = 'active' where id = p_room_id;
  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'room_resumed', '{}'::jsonb);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.finish_room(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_round_id uuid;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status = 'finished' then raise exception 'INVALID_TRANSITION'; end if;

  for v_round_id in
    select id from public.rounds
    where room_id = p_room_id and status in ('selecting', 'answering', 'review')
  loop
    update public.team_rounds
       set status = 'timeout'
     where round_id = v_round_id and status in ('selecting', 'answering');
    update public.rounds
       set status = 'finished', finished_at = now(), paused_at = null
     where id = v_round_id;
    perform public.recalculate_round_scores(v_round_id);
  end loop;

  update public.rooms
     set status = 'finished', finished_at = now()
   where id = p_room_id;

  insert into public.room_events (room_id, actor_profile_id, event_type, payload)
  values (p_room_id, auth.uid(), 'room_finished', '{}'::jsonb);

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Scoring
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
    coalesce((
      select sum(a.score_awarded)
      from public.answers a
      where a.team_round_id = tr.id
        and a.grading_status <> 'pending'
    ), 0),
    0,
    coalesce((
      select rq.max_points
      from public.round_questions rq
      where rq.team_round_id = tr.id and rq.sequence = 1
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
-- Read RPCs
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
  v_rq public.round_questions%rowtype;
  v_q public.questions%rowtype;
  v_options jsonb := '[]'::jsonb;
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

  select * into v_rq from public.round_questions
   where team_round_id = p_team_round_id and sequence = 1;
  if not found then raise exception 'ROUND_NOT_ANSWERING'; end if;

  select * into v_q from public.questions where id = v_rq.question_id;

  if v_q.question_type = 'multiple_choice' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'label', option_label, 'text', option_text
    ) order by sort_order), '[]'::jsonb)
    into v_options
    from public.question_options where question_id = v_q.id;
  elsif v_q.question_type = 'true_false' then
    v_options := jsonb_build_array(
      jsonb_build_object('label', 'true', 'text', 'Benar'),
      jsonb_build_object('label', 'false', 'text', 'Salah')
    );
  end if;

  return jsonb_build_object(
    'team_round_id', v_tr.id,
    'round_id', v_tr.round_id,
    'question', jsonb_build_object(
      'id', v_q.id,
      'text', v_q.question_text,
      'type', v_q.question_type,
      'difficulty_level', v_q.difficulty_level,
      'base_points', v_rq.max_points,
      'options', v_options
    ),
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
    'question', case when q.id is null then null else jsonb_build_object(
      'id', q.id, 'text', q.question_text, 'type', q.question_type,
      'max_points', rq.max_points,
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label', o.option_label, 'text', o.option_text
        ) order by o.sort_order), '[]'::jsonb)
        from public.question_options o where o.question_id = q.id
      )
    ) end,
    'answer', case when a.id is null then null else jsonb_build_object(
      'id', a.id, 'data', a.answer_data, 'score', a.score_awarded,
      'max_points', a.max_points, 'grading_status', a.grading_status,
      'is_correct', a.is_correct, 'feedback', a.feedback
    ) end,
    'key', case when q.id is null then null else jsonb_build_object(
      'answer_data', k.answer_data,
      'explanation', k.explanation,
      'source_reference', k.source_reference,
      'rubric', k.rubric,
      'grading_notes', case when v_is_staff then k.grading_notes else null end
    ) end
  ) order by t.team_name), '[]'::jsonb)
  into v_rows
  from public.team_rounds tr
  join public.teams t on t.id = tr.team_id
  left join public.round_questions rq on rq.team_round_id = tr.id and rq.sequence = 1
  left join public.questions q on q.id = rq.question_id
  left join public.answers a on a.team_round_id = tr.id
  left join public.question_answer_keys k on k.question_id = q.id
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

create or replace function public.get_leaderboard(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.is_staff_for_room(p_room_id) or public.is_participant_of(p_room_id)) then
    raise exception 'FORBIDDEN';
  end if;
  return public.leaderboard_json(p_room_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Dry-run availability check (uses the same matching, writes nothing)
-- ---------------------------------------------------------------------------
create or replace function public.check_question_availability(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_round uuid;
  v_level int;
  v_count int;
  v_result jsonb := '[]'::jsonb;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;

  select id into v_round from public.rounds
   where room_id = p_room_id order by round_number desc limit 1;
  if v_round is null then
    return jsonb_build_object('ok', true, 'levels', '[]'::jsonb);
  end if;

  for v_level in 1..4 loop
    begin
      select count(*) into v_count
      from public.distribute_for_level(v_round, v_level);
      v_result := v_result || jsonb_build_array(
        jsonb_build_object('level', v_level, 'ok', true, 'matched', v_count));
    exception when others then
      v_result := v_result || jsonb_build_array(
        jsonb_build_object('level', v_level, 'ok', false, 'error', sqlerrm));
    end;
  end loop;

  return jsonb_build_object('ok', true, 'levels', v_result);
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduled maintenance
-- ---------------------------------------------------------------------------
create or replace function public.finalize_expired_rounds()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_count int := 0;
begin
  for r in
    select ro.id
    from public.rounds ro
    join public.rooms rm on rm.id = ro.room_id
    where ro.status = 'answering'
      and ro.paused_at is null
      and ro.ends_at is not null
      and ro.ends_at <= now()
      and rm.status = 'active'
    for update of ro skip locked
  loop
    update public.team_rounds
       set status = 'timeout'
     where round_id = r.id and status in ('selecting', 'answering');

    update public.rounds
       set status = 'review', review_started_at = now()
     where id = r.id;

    perform public.recalculate_round_scores(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.expire_rooms()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count int;
begin
  update public.rooms
     set status = 'finished', finished_at = now()
   where status = 'waiting' and expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Schedule maintenance jobs (no-op when pg_cron is unavailable)
-- ---------------------------------------------------------------------------
do $$
begin
  perform cron.schedule(
    'finalize-expired-rounds',
    '5 seconds',
    'select public.finalize_expired_rounds();'
  );
  perform cron.schedule(
    'expire-rooms',
    '*/10 * * * *',
    'select public.expire_rooms();'
  );
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- Schema cache + permissions
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';

revoke all on function public.generate_room_code() from public, anon, authenticated;
revoke all on function public.distribute_for_level(uuid, int) from public, anon, authenticated;
revoke all on function public.kuhn_try(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.recalculate_round_scores(uuid) from public, anon, authenticated;
revoke all on function public.leaderboard_json(uuid) from public, anon, authenticated;
revoke all on function public.finalize_expired_rounds() from public, anon, authenticated;
revoke all on function public.expire_rooms() from public, anon, authenticated;

grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_staff_for_room(uuid) to authenticated;
grant execute on function public.is_participant_of(uuid) to authenticated;
grant execute on function public.my_participant_id(uuid) to authenticated;
grant execute on function public.my_team_id(uuid) to authenticated;

grant execute on function public.create_room(text, int, int) to authenticated;
grant execute on function public.update_room(uuid, text, int, int) to authenticated;
grant execute on function public.create_team(uuid, text) to authenticated;
grant execute on function public.delete_team(uuid) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.assign_team(uuid, uuid, uuid) to authenticated;
grant execute on function public.join_room(text, text, text) to authenticated;
grant execute on function public.touch_session(uuid, text) to authenticated;
grant execute on function public.set_representative(uuid, uuid) to authenticated;
grant execute on function public.start_round(uuid) to authenticated;
grant execute on function public.select_difficulty(uuid, int) to authenticated;
grant execute on function public.start_answering(uuid, boolean) to authenticated;
grant execute on function public.open_review(uuid) to authenticated;
grant execute on function public.submit_answer(uuid, jsonb) to authenticated;
grant execute on function public.grade_answer(uuid, int, text) to authenticated;
grant execute on function public.finish_round(uuid) to authenticated;
grant execute on function public.pause_room(uuid) to authenticated;
grant execute on function public.resume_room(uuid) to authenticated;
grant execute on function public.finish_room(uuid) to authenticated;
grant execute on function public.get_room_state(text) to authenticated;
grant execute on function public.get_my_question(uuid) to authenticated;
grant execute on function public.get_review_round(uuid) to authenticated;
grant execute on function public.get_leaderboard(uuid) to authenticated;
grant execute on function public.check_question_availability(uuid) to authenticated;
