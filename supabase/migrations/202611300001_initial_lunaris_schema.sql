-- Lunaris initial schema. Apply only to a dedicated Lunaris Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 32),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,6}-[A-Z0-9]{2,4}$'),
  host_user_id uuid not null references auth.users(id),
  status text not null default 'lobby' check (status in ('lobby','in_game','closed')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat smallint not null check (seat between 1 and 18),
  status text not null default 'connected' check (status in ('connected','disconnected','dead','left')),
  reconnect_token_hash text,
  disconnected_at timestamptz,
  created_at timestamptz not null default now(),
  unique (room_id, user_id),
  unique (room_id, seat)
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  phase text not null default 'lobby',
  phase_deadline timestamptz,
  state jsonb not null default '{}'::jsonb,
  version bigint not null default 0,
  winner text check (winner in ('village','wolves')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (room_id)
);

create table if not exists public.game_players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('wolf','villager','seer','witch','hunter','guard')),
  is_alive boolean not null default true,
  role_revealed boolean not null default false,
  witch_save_used boolean not null default false,
  witch_poison_used boolean not null default false,
  hunter_shot_used boolean not null default false,
  last_guard_target_id uuid,
  created_at timestamptz not null default now(),
  unique (game_id, user_id)
);

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  sequence bigint not null,
  event_type text not null,
  visibility text not null default 'public' check (visibility in ('public','private','wolves','dead')),
  recipient_user_id uuid references auth.users(id),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (game_id, sequence)
);

create table if not exists public.player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  games_played integer not null default 0 check (games_played >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists rooms_code_idx on public.rooms(code);
create index if not exists room_players_room_status_idx on public.room_players(room_id, status);
create index if not exists games_status_deadline_idx on public.games(status, phase_deadline);
create index if not exists game_players_game_alive_idx on public.game_players(game_id, is_alive);
create index if not exists game_events_game_sequence_idx on public.game_events(game_id, sequence);

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.games enable row level security;
alter table public.game_players enable row level security;
alter table public.game_events enable row level security;
alter table public.player_stats enable row level security;

-- No direct client policies for game state. The trusted game server uses a server-only
-- service-role client after authenticating the caller and enforcing game-specific rules.
create policy "Players can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "Players can create their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "Players can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
create policy "Players can read their own stats"
  on public.player_stats for select to authenticated
  using ((select auth.uid()) = user_id);
