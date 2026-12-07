-- ---------------------------------------------------------------------------
-- Team assignment + round start guards
--
-- Fixes two related gaps:
--   1. assign_team only worked while the room status was 'waiting', so a
--      participant who joined late could never be placed once a round had
--      already started (their player page stayed stuck on "waiting for team").
--   2. start_round only checked that a team existed, not that a team had
--      members or that every participant was assigned. Moderators could start
--      an empty/broken round with no way back.
--
-- assign_team can now run while the current round is in 'selecting' (moving a
-- participant between teams during selection is allowed and idempotent), but it
-- is still blocked once answering/review begins. start_round now refuses to
-- create a round until at least one team has members and every participant has
-- a team.
-- ---------------------------------------------------------------------------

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
  v_round public.rounds%rowtype;
  v_selecting boolean := false;
begin
  if not public.is_staff_for_room(p_room_id) then raise exception 'FORBIDDEN'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status not in ('waiting', 'active', 'paused') then
    raise exception 'INVALID_TRANSITION';
  end if;

  -- Look at the round currently in play (there is at most one).
  select * into v_round
    from public.rounds
   where room_id = p_room_id
     and status in ('selecting', 'answering', 'review')
   order by round_number desc
   limit 1;
  if found then
    if v_round.status <> 'selecting' then
      raise exception 'INVALID_TRANSITION';
    end if;
    v_selecting := true;
  end if;

  if not exists (
    select 1 from public.participants
    where id = p_participant_id and room_id = p_room_id
  ) then
    raise exception 'NOT_TEAM_MEMBER';
  end if;
  if not exists (
    select 1 from public.teams
    where id = p_team_id and room_id = p_room_id
  ) then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  begin
    insert into public.team_members (room_id, team_id, participant_id)
    values (p_room_id, p_team_id, p_participant_id);
  exception when unique_violation then
    raise exception 'INVALID_TRANSITION';
  end;

  -- A team created (or first joined) while selection is open still needs its
  -- team_round row for the active round.
  if v_selecting then
    insert into public.team_rounds (room_id, round_id, team_id, status)
    values (p_room_id, v_round.id, p_team_id, 'selecting')
    on conflict (round_id, team_id) do nothing;
  end if;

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

create or replace function public.start_round(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
  v_round_id uuid;
  v_number int;
  v_teams int;
  v_teams_with_members int;
  v_unassigned int;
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
  if v_teams = 0 then raise exception 'NO_TEAMS'; end if;

  select count(*) into v_teams_with_members
    from public.teams t
   where t.room_id = p_room_id
     and exists (select 1 from public.team_members tm where tm.team_id = t.id);
  if v_teams_with_members = 0 then raise exception 'NO_TEAM_MEMBERS'; end if;

  select count(*) into v_unassigned
    from public.participants p
   where p.room_id = p_room_id
     and not exists (select 1 from public.team_members tm where tm.participant_id = p.id);
  if v_unassigned > 0 then raise exception 'UNASSIGNED_PARTICIPANTS'; end if;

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
