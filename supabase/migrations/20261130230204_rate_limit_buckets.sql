-- Separate command and chat rate-limit buckets so their windows cannot interfere.
alter table public.room_command_limits
  add column if not exists bucket text not null default 'general';

alter table public.room_command_limits
  drop constraint if exists room_command_limits_pkey;

alter table public.room_command_limits
  add constraint room_command_limits_pkey primary key (user_id, bucket);

drop function if exists public.consume_room_command_limit(uuid, integer, integer);

create function public.consume_room_command_limit(
  p_user_id uuid,
  p_limit integer default 40,
  p_window_ms integer default 10000,
  p_bucket text default 'general'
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
  if p_user_id is null or p_limit < 1 or p_limit > 1000
     or p_window_ms < 100 or p_window_ms > 60000
     or p_bucket is null or p_bucket !~ '^[a-z_]{1,24}$' then
    raise exception 'invalid_rate_limit_parameters' using errcode = '22023';
  end if;

  insert into public.room_command_limits(user_id, bucket, window_started_at, request_count)
  values (p_user_id, p_bucket, v_now, 1)
  on conflict (user_id, bucket) do update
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

revoke all on function public.consume_room_command_limit(uuid, integer, integer, text) from public, anon, authenticated;
grant execute on function public.consume_room_command_limit(uuid, integer, integer, text) to service_role;
