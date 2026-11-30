-- Versioned, compare-and-swap room snapshots for stateless Vercel handlers.
-- Existing snapshots remain readable at version 0; no gameplay data is rewritten.

alter table public.room_snapshots
  add column if not exists version bigint not null default 0,
  add column if not exists room_status text,
  add column if not exists phase_deadline timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.room_snapshots'::regclass
      and conname = 'room_snapshots_version_nonnegative'
  ) then
    alter table public.room_snapshots
      add constraint room_snapshots_version_nonnegative check (version >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.room_snapshots'::regclass
      and conname = 'room_snapshots_status_valid'
  ) then
    alter table public.room_snapshots
      add constraint room_snapshots_status_valid
      check (room_status is null or room_status in ('LOBBY', 'PLAYING', 'FINISHED'));
  end if;
end
$$;

create index if not exists room_snapshots_deadline_idx
  on public.room_snapshots (phase_deadline)
  where phase_deadline is not null;

create table if not exists public.room_snapshot_events (
  code text not null references public.room_snapshots(code) on delete cascade,
  version bigint not null check (version > 0),
  event_type text not null check (char_length(event_type) between 1 and 64),
  public_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (code, version)
);

alter table public.room_snapshot_events enable row level security;
revoke all on table public.room_snapshot_events from anon, authenticated;
grant select, insert, update, delete on table public.room_snapshot_events to service_role;
grant usage, select on sequence public.room_snapshot_events_version_seq to service_role;

create or replace function public.commit_room_snapshot(
  p_code text,
  p_owner_id text,
  p_expected_version bigint,
  p_payload jsonb,
  p_event_type text default 'state_changed',
  p_public_payload jsonb default '{}'::jsonb
)
returns table(committed boolean, version bigint)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_version bigint;
  v_deadline timestamptz;
  v_status text;
begin
  if p_code !~ '^[A-Z0-9]{4}-[A-Z0-9]{3}$' then
    raise exception 'invalid_room_code' using errcode = '22023';
  end if;
  if p_owner_id is null or length(p_owner_id) = 0 or length(p_owner_id) > 128 then
    raise exception 'invalid_owner_id' using errcode = '22023';
  end if;
  if p_expected_version < 0 or p_expected_version is null then
    raise exception 'invalid_expected_version' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 262144 then
    raise exception 'invalid_or_oversized_snapshot' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_public_payload, '{}'::jsonb)) <> 'object'
     or octet_length(coalesce(p_public_payload, '{}'::jsonb)::text) > 8192 then
    raise exception 'invalid_or_oversized_event_payload' using errcode = '22023';
  end if;
  if p_event_type is null or char_length(p_event_type) not between 1 and 64 then
    raise exception 'invalid_event_type' using errcode = '22023';
  end if;

  v_status := p_payload ->> 'status';
  if v_status is not null and v_status not in ('LOBBY', 'PLAYING', 'FINISHED') then
    raise exception 'invalid_room_status' using errcode = '22023';
  end if;

  if p_payload #>> '{game,deadline}' is not null then
    if (p_payload #>> '{game,deadline}') !~ '^-?[0-9]+([.][0-9]+)?$' then
      raise exception 'invalid_phase_deadline' using errcode = '22023';
    end if;
    v_deadline := pg_catalog.to_timestamp((p_payload #>> '{game,deadline}')::double precision / 1000.0);
  else
    v_deadline := null;
  end if;

  insert into public.room_snapshots
    (code, owner_id, payload, version, room_status, phase_deadline, updated_at)
  values
    (p_code, p_owner_id, p_payload, p_expected_version + 1, v_status, v_deadline, pg_catalog.now())
  on conflict (code) do update
    set owner_id = excluded.owner_id,
        payload = excluded.payload,
        version = public.room_snapshots.version + 1,
        room_status = excluded.room_status,
        phase_deadline = excluded.phase_deadline,
        updated_at = pg_catalog.now()
    where public.room_snapshots.version = p_expected_version
  returning public.room_snapshots.version into v_version;

  if v_version is null then
    return query select false, null::bigint;
    return;
  end if;

  insert into public.room_snapshot_events(code, version, event_type, public_payload)
  values (p_code, v_version, p_event_type, coalesce(p_public_payload, '{}'::jsonb));

  return query select true, v_version;
end;
$function$;

revoke all on function public.commit_room_snapshot(text, text, bigint, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.commit_room_snapshot(text, text, bigint, jsonb, text, jsonb) to service_role;
