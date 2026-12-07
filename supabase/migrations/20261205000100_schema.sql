-- =============================================================================
-- SOSMIN — 01. Extensions, enums, helpers, tables, triggers
-- Target: Supabase PostgreSQL 15+
-- =============================================================================

create schema if not exists extensions;

do $$
begin
  create extension if not exists pgcrypto with schema extensions;
exception when others then
  raise notice 'pgcrypto already present or not installable: %', sqlerrm;
end $$;

do $$
begin
  create extension if not exists pg_cron with schema extensions;
exception when others then
  raise notice 'pg_cron not available (scheduled via Edge Function fallback): %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('super_admin', 'moderator');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.room_status as enum ('waiting', 'active', 'paused', 'finished');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.round_status as enum ('selecting', 'answering', 'review', 'finished');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.team_round_status as enum ('selecting', 'answering', 'submitted', 'timeout', 'skipped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.question_type as enum ('multiple_choice', 'true_false', 'essay', 'case_study');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.grading_status as enum ('pending', 'auto_graded', 'manually_graded');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   varchar(120) not null check (length(btrim(full_name)) between 1 and 120),
  role        public.user_role not null default 'moderator',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 100),
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists categories_name_lower_uq on public.categories (lower(name));

create table if not exists public.questions (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.categories(id) on delete restrict,
  question_text    text not null check (length(btrim(question_text)) between 5 and 5000),
  question_type    public.question_type not null,
  difficulty_level smallint not null check (difficulty_level between 1 and 4),
  base_points      int not null check (base_points >= 0),
  is_active        boolean not null default true,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists questions_level_idx on public.questions (difficulty_level) where is_active;
create index if not exists questions_category_idx on public.questions (category_id);

create table if not exists public.question_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions(id) on delete cascade,
  option_label varchar(5) not null,
  option_text  text not null check (length(btrim(option_text)) between 1 and 2000),
  sort_order   smallint not null default 0,
  unique (question_id, option_label),
  unique (question_id, sort_order)
);

create table if not exists public.question_answer_keys (
  question_id      uuid primary key references public.questions(id) on delete cascade,
  answer_data      jsonb not null,
  explanation      text,
  source_reference text,
  rubric           jsonb,
  grading_notes    text,
  updated_at       timestamptz not null default now()
);

create table if not exists public.rooms (
  id                        uuid primary key default gen_random_uuid(),
  room_code                 varchar(12) not null unique
                            check (room_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  room_name                 varchar(120) not null check (length(btrim(room_name)) between 1 and 120),
  host_id                   uuid not null references public.profiles(id) on delete restrict,
  status                    public.room_status not null default 'waiting',
  max_teams                 int not null default 8 check (max_teams between 2 and 20),
  question_duration_seconds int not null default 60
                            check (question_duration_seconds between 10 and 3600),
  current_round_number      int not null default 0 check (current_round_number >= 0),
  expires_at                timestamptz not null default now() + interval '24 hours',
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  finished_at               timestamptz
);

create table if not exists public.participants (
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null references public.rooms(id) on delete cascade,
  auth_user_id       uuid references auth.users(id) on delete set null,
  display_name       varchar(80) not null check (length(btrim(display_name)) between 1 and 80),
  is_connected       boolean not null default false,
  joined_at          timestamptz not null default now(),
  last_seen_at       timestamptz not null default now(),
  unique (id, room_id),
  unique (room_id, auth_user_id)
);
create unique index if not exists participants_room_display_name_uq
  on public.participants (room_id, lower(display_name));
create index if not exists participants_room_idx on public.participants (room_id);
create index if not exists participants_auth_user_idx on public.participants (auth_user_id);

create table if not exists public.participant_sessions (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  token_hash     text not null,
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);

create table if not exists public.teams (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  team_name  varchar(80) not null check (length(btrim(team_name)) between 1 and 80),
  team_code  varchar(12),
  created_at timestamptz not null default now(),
  unique (room_id, team_name),
  unique (id, room_id)
);
create index if not exists teams_room_idx on public.teams (room_id);

create table if not exists public.team_members (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null,
  team_id           uuid not null,
  participant_id    uuid not null,
  is_representative boolean not null default false,
  joined_at         timestamptz not null default now(),
  unique (participant_id),
  unique (team_id, participant_id),
  constraint team_members_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint team_members_participant_room_fk
    foreign key (participant_id, room_id) references public.participants(id, room_id) on delete cascade
);
create unique index if not exists team_members_one_representative_uq
  on public.team_members (team_id) where is_representative;
create index if not exists team_members_team_idx on public.team_members (team_id);
create index if not exists team_members_participant_idx on public.team_members (participant_id);

create table if not exists public.rounds (
  id                   uuid primary key default gen_random_uuid(),
  room_id              uuid not null references public.rooms(id) on delete cascade,
  round_number         int not null check (round_number > 0),
  status               public.round_status not null default 'selecting',
  selection_started_at timestamptz,
  started_at           timestamptz,
  ends_at              timestamptz,
  paused_at            timestamptz,
  total_paused_ms      bigint not null default 0 check (total_paused_ms >= 0),
  review_started_at    timestamptz,
  finished_at          timestamptz,
  created_at           timestamptz not null default now(),
  unique (room_id, round_number),
  unique (id, room_id),
  check (ends_at is null or started_at is null or ends_at > started_at)
);
create index if not exists rounds_room_number_idx on public.rounds (room_id, round_number);
create index if not exists rounds_active_deadline_idx
  on public.rounds (ends_at) where status = 'answering' and paused_at is null;

create table if not exists public.team_rounds (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null,
  round_id       uuid not null,
  team_id        uuid not null,
  selected_level smallint check (selected_level between 1 and 4),
  status         public.team_round_status not null default 'selecting',
  selected_at    timestamptz,
  submitted_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (round_id, team_id),
  unique (id, round_id),
  constraint team_rounds_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade,
  constraint team_rounds_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade
);
create index if not exists team_rounds_round_idx on public.team_rounds (round_id);
create index if not exists team_rounds_team_idx on public.team_rounds (team_id);
create index if not exists team_rounds_room_idx on public.team_rounds (room_id);

create table if not exists public.round_questions (
  id            uuid primary key default gen_random_uuid(),
  round_id      uuid not null,
  team_round_id uuid not null,
  question_id   uuid not null references public.questions(id) on delete restrict,
  sequence      int not null default 1 check (sequence > 0),
  max_points    int not null check (max_points >= 0),
  assigned_at   timestamptz not null default now(),
  unique (team_round_id, sequence),
  unique (team_round_id, question_id),
  unique (round_id, question_id),
  constraint round_questions_team_round_fk
    foreign key (team_round_id, round_id) references public.team_rounds(id, round_id) on delete cascade
);
create index if not exists round_questions_round_idx on public.round_questions (round_id);
create index if not exists round_questions_question_idx on public.round_questions (question_id);

create table if not exists public.team_question_history (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  team_id     uuid not null,
  round_id    uuid not null,
  question_id uuid not null references public.questions(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  unique (room_id, team_id, question_id),
  unique (round_id, team_id),
  unique (round_id, question_id),
  constraint team_question_history_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint team_question_history_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade
);
create index if not exists team_question_history_team_idx
  on public.team_question_history (room_id, team_id);

create table if not exists public.answers (
  id             uuid primary key default gen_random_uuid(),
  team_round_id  uuid not null unique references public.team_rounds(id) on delete cascade,
  submitted_by   uuid references public.participants(id) on delete set null,
  answer_data    jsonb not null,
  max_points     int not null check (max_points >= 0),
  is_correct     boolean,
  score_awarded  int check (score_awarded >= 0),
  grading_status public.grading_status not null default 'pending',
  feedback       text,
  graded_by      uuid references public.profiles(id) on delete set null,
  submitted_at   timestamptz not null default now(),
  graded_at      timestamptz,
  check (score_awarded is null or score_awarded <= max_points),
  check (
    (grading_status = 'pending' and score_awarded is null)
    or (grading_status <> 'pending' and score_awarded is not null)
  )
);
create index if not exists answers_team_round_idx on public.answers (team_round_id);

create table if not exists public.scores (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  team_id      uuid not null,
  round_id     uuid not null,
  base_points  int not null default 0 check (base_points >= 0),
  bonus_points int not null default 0 check (bonus_points >= 0),
  max_points   int not null default 0 check (max_points >= 0),
  total_points int generated always as (base_points + bonus_points) stored,
  graded_at    timestamptz,
  created_at   timestamptz not null default now(),
  unique (team_id, round_id),
  constraint scores_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint scores_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade
);
create index if not exists scores_room_idx on public.scores (room_id);
create index if not exists scores_round_idx on public.scores (round_id);

create table if not exists public.room_events (
  id                   bigint generated always as identity primary key,
  room_id              uuid not null references public.rooms(id) on delete cascade,
  actor_profile_id     uuid references public.profiles(id) on delete set null,
  actor_participant_id uuid references public.participants(id) on delete set null,
  event_type           varchar(80) not null,
  payload              jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now()
);
create index if not exists room_events_room_created_idx
  on public.room_events (room_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helper functions (defined after tables so SQL bodies validate cleanly;
-- SECURITY DEFINER avoids recursive RLS checks)
-- ---------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'super_admin'
  );
$$;

create or replace function public.is_staff_for_room(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.rooms r
    join public.profiles p on p.id = auth.uid()
    where r.id = p_room_id
      and p.is_active
      and (p.role = 'super_admin'
           or (p.role = 'moderator' and r.host_id = p.id))
  );
$$;

create or replace function public.is_participant_of(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.participants p
    where p.room_id = p_room_id and p.auth_user_id = auth.uid()
  );
$$;

create or replace function public.my_participant_id(p_room_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.participants p
  where p.room_id = p_room_id and p.auth_user_id = auth.uid()
  limit 1;
$$;

create or replace function public.my_team_id(p_room_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select tm.team_id
  from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  where tm.room_id = p_room_id and p.auth_user_id = auth.uid()
  limit 1;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
do $$ begin
  create trigger profiles_touch before update on public.profiles
    for each row execute function public.touch_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger categories_touch before update on public.categories
    for each row execute function public.touch_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger questions_touch before update on public.questions
    for each row execute function public.touch_updated_at();
exception when duplicate_object then null; end $$;

do $$ begin
  create trigger rooms_touch before update on public.rooms
    for each row execute function public.touch_updated_at();
exception when duplicate_object then null; end $$;

-- Ensure the assigned question matches the team's selected level.
create or replace function public.validate_round_question_level()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_selected smallint;
  v_level smallint;
begin
  select tr.selected_level, q.difficulty_level
    into v_selected, v_level
  from public.team_rounds tr
  join public.questions q on q.id = new.question_id
  where tr.id = new.team_round_id;

  if v_selected is null then
    raise exception 'LEVEL_NOT_SELECTED';
  end if;
  if v_level <> v_selected then
    raise exception 'LEVEL_MISMATCH';
  end if;
  return new;
end;
$$;

do $$ begin
  create trigger round_questions_level_check
    before insert or update on public.round_questions
    for each row execute function public.validate_round_question_level();
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Realtime publication
-- ---------------------------------------------------------------------------
do $$
declare
  v_table text;
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    raise notice 'supabase_realtime publication not found; Realtime disabled';
    return;
  end if;

  foreach v_table in array array[
    'rooms', 'rounds', 'team_rounds', 'answers',
    'scores', 'participants', 'teams', 'team_members'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I', v_table
      );
    end if;
  end loop;
end $$;

alter table public.rooms        replica identity full;
alter table public.rounds       replica identity full;
alter table public.team_rounds  replica identity full;
alter table public.answers      replica identity full;
alter table public.participants replica identity full;
alter table public.teams        replica identity full;
alter table public.team_members replica identity full;

-- `scores.total_points` is a generated column; PostgreSQL refuses
-- REPLICA IDENTITY FULL when a generated column is not published, so keep
-- the default (primary key) identity for this table.
alter table public.scores replica identity default;
