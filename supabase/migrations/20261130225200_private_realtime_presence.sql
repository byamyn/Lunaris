-- Private per-user Realtime delivery and durable online presence for Vercel Functions.
-- All writes are performed by trusted server code using the service-role key.

create table if not exists public.room_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_code text not null references public.room_snapshots(code) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists room_presence_room_expiry_idx
  on public.room_presence (room_code, expires_at);

alter table public.room_presence enable row level security;
revoke all on table public.room_presence from anon, authenticated;
grant select, insert, update, delete on table public.room_presence to service_role;

create table if not exists public.room_command_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);

alter table public.room_command_limits enable row level security;
revoke all on table public.room_command_limits from anon, authenticated;
grant select, insert, update, delete on table public.room_command_limits to service_role;

create or replace function public.consume_room_command_limit(
  p_user_id uuid,
  p_limit integer default 40,
  p_window_ms integer default 10000
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_count integer;
  v_now timestamptz := pg_catalog.now();
begin
  if p_user_id is null or p_limit < 1 or p_limit > 1000 or p_window_ms < 100 or p_window_ms > 60000 then
    raise exception 'invalid_rate_limit_parameters' using errcode = '22023';
  end if;

  insert into public.room_command_limits(user_id, window_started_at, request_count)
  values (p_user_id, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case
          when public.room_command_limits.window_started_at
               + pg_catalog.make_interval(secs => p_window_ms::double precision / 1000.0) <= v_now
          then v_now else public.room_command_limits.window_started_at end,
        request_count = case
          when public.room_command_limits.window_started_at
               + pg_catalog.make_interval(secs => p_window_ms::double precision / 1000.0) <= v_now
          then 1 else public.room_command_limits.request_count + 1 end
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$function$;

revoke all on function public.consume_room_command_limit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_room_command_limit(uuid, integer, integer) to service_role;

drop policy if exists "Lunaris users can receive only their private broadcasts" on realtime.messages;
create policy "Lunaris users can receive only their private broadcasts"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) = 'user:' || (select auth.uid())::text
);

