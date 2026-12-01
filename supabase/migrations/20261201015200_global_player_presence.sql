-- Global player presence, independent of room membership.
-- A 45-second lease is refreshed by the authenticated game heartbeat.

create table if not exists public.player_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists player_presence_expiry_idx
  on public.player_presence (expires_at);

alter table public.player_presence enable row level security;
revoke all on table public.player_presence from public, anon, authenticated;
grant select, insert, update, delete on table public.player_presence to service_role;
