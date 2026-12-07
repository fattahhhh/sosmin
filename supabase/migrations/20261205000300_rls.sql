-- =============================================================================
-- SOSMIN — 03. Row Level Security
-- Only SELECT policies are defined for clients. All writes go through RPCs.
-- =============================================================================

alter table public.profiles               enable row level security;
alter table public.categories             enable row level security;
alter table public.questions              enable row level security;
alter table public.question_options       enable row level security;
alter table public.question_answer_keys   enable row level security;
alter table public.rooms                  enable row level security;
alter table public.participants           enable row level security;
alter table public.participant_sessions   enable row level security;
alter table public.teams                  enable row level security;
alter table public.team_members           enable row level security;
alter table public.rounds                 enable row level security;
alter table public.team_rounds            enable row level security;
alter table public.round_questions        enable row level security;
alter table public.team_question_history  enable row level security;
alter table public.answers                enable row level security;
alter table public.scores                 enable row level security;
alter table public.room_events            enable row level security;

-- ---------------------------------------------------------------------------
-- Helper used by the answers policy
-- ---------------------------------------------------------------------------
create or replace function public.can_view_answer(p_team_round_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.team_rounds tr
    join public.rounds r on r.id = tr.round_id
    where tr.id = p_team_round_id
      and (
        public.is_staff_for_room(tr.room_id)
        or exists (
          select 1
          from public.team_members tm
          join public.participants p on p.id = tm.participant_id
          where tm.team_id = tr.team_id and p.auth_user_id = auth.uid()
        )
        or (r.status in ('review', 'finished') and public.is_participant_of(tr.room_id))
      )
  );
$$;

grant execute on function public.can_view_answer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Question bank (staff only; keys are never selectable)
-- ---------------------------------------------------------------------------
drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
  for select to authenticated using (public.is_staff());

drop policy if exists questions_select on public.questions;
create policy questions_select on public.questions
  for select to authenticated using (public.is_staff());

drop policy if exists question_options_select on public.question_options;
create policy question_options_select on public.question_options
  for select to authenticated
  using (public.is_staff() and exists (
    select 1 from public.questions q
    where q.id = question_options.question_id and q.is_active
  ));

-- question_answer_keys: no policy on purpose.

-- ---------------------------------------------------------------------------
-- Room-scoped reads
-- ---------------------------------------------------------------------------
drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms
  for select to authenticated
  using (public.is_staff_for_room(id) or public.is_participant_of(id));

drop policy if exists participants_select on public.participants;
create policy participants_select on public.participants
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

drop policy if exists team_members_select on public.team_members;
create policy team_members_select on public.team_members
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

drop policy if exists rounds_select on public.rounds;
create policy rounds_select on public.rounds
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

drop policy if exists team_rounds_select on public.team_rounds;
create policy team_rounds_select on public.team_rounds
  for select to authenticated
  using (public.is_staff_for_room(room_id) or team_id = public.my_team_id(room_id));

drop policy if exists round_questions_select_staff on public.round_questions;
create policy round_questions_select_staff on public.round_questions
  for select to authenticated using (public.is_staff());

drop policy if exists team_question_history_select_staff on public.team_question_history;
create policy team_question_history_select_staff on public.team_question_history
  for select to authenticated using (public.is_staff());

drop policy if exists answers_select on public.answers;
create policy answers_select on public.answers
  for select to authenticated using (public.can_view_answer(team_round_id));

drop policy if exists scores_select on public.scores;
create policy scores_select on public.scores
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

drop policy if exists room_events_select_staff on public.room_events;
create policy room_events_select_staff on public.room_events
  for select to authenticated using (public.is_staff_for_room(room_id));

-- participant_sessions: no policy on purpose.

-- ---------------------------------------------------------------------------
-- Grants: authenticated may SELECT; anon has no table access.
-- Writes are performed exclusively by SECURITY DEFINER RPCs.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;

grant select on
  public.profiles,
  public.categories,
  public.questions,
  public.question_options,
  public.rooms,
  public.participants,
  public.teams,
  public.team_members,
  public.rounds,
  public.team_rounds,
  public.round_questions,
  public.team_question_history,
  public.answers,
  public.scores,
  public.room_events
to authenticated;

-- service_role (service key, server actions only) needs full DML access.
-- Newer Supabase projects do not grant new tables to the Data API
-- automatically, so RLS alone is not sufficient.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
