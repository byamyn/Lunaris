-- Durable server snapshots. The table is private to the trusted game server.
create table if not exists public.room_snapshots (
  code text primary key check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{3}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.room_snapshots enable row level security;
revoke all on public.room_snapshots from anon, authenticated;
