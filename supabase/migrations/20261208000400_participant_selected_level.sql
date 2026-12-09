-- Participants need to see which teams have already picked a level so the
-- "Sudah memilih x/y" counter on the level-selection screen is accurate.
-- Team lists for participants intentionally stay small, but selected_level is
-- public information during the selecting stage.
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
      'members', (select count(*) from public.team_members tm where tm.team_id = t.id),
      'selected_level', (
        select tr.selected_level from public.team_rounds tr
        where v_round.id is not null and tr.round_id = v_round.id and tr.team_id = t.id
      )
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

grant execute on function public.get_room_state(text) to authenticated;
