-- Durable match history and atomic per-player statistics.
create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  winner text not null check (winner in ('village','wolves')),
  player_count smallint not null check (player_count between 6 and 18),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  constraint match_results_room_started_unique unique (room_code, started_at)
);

create table if not exists public.match_result_players (
  match_id uuid not null references public.match_results(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null check (role in ('wolf','villager','seer','witch','hunter','guard')),
  team text not null check (team in ('village','wolves')),
  won boolean not null,
  alive_at_end boolean not null,
  primary key (match_id, user_id)
);

create index if not exists match_results_ended_at_idx on public.match_results(ended_at desc);
create index if not exists match_result_players_user_match_idx on public.match_result_players(user_id, match_id);

alter table public.match_results enable row level security;
alter table public.match_result_players enable row level security;
revoke all on table public.match_results from anon, authenticated;
revoke all on table public.match_result_players from anon, authenticated;
grant select, insert, update, delete on table public.match_results to service_role;
grant select, insert, update, delete on table public.match_result_players to service_role;
grant select, insert, update on table public.player_stats to service_role;

create or replace function public.record_lunaris_match(
  p_room_code text,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_winner text,
  p_players jsonb
)
returns table(match_id uuid, inserted boolean)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_match_id uuid;
  v_player jsonb;
  v_user_id uuid;
  v_role text;
  v_team text;
  v_won boolean;
  v_count integer;
begin
  if p_room_code !~ '^[A-Z0-9]{4}-[A-Z0-9]{3}$'
     or p_winner not in ('village','wolves')
     or p_started_at is null or p_ended_at is null or p_ended_at < p_started_at
     or jsonb_typeof(p_players) <> 'array' then
    raise exception 'invalid_match_payload';
  end if;

  v_count := jsonb_array_length(p_players);
  if v_count < 6 or v_count > 18 then
    raise exception 'invalid_player_count';
  end if;

  insert into public.match_results(
    room_code, winner, player_count, started_at, ended_at, duration_seconds
  ) values (
    p_room_code, p_winner, v_count, p_started_at, p_ended_at,
    greatest(0, floor(extract(epoch from (p_ended_at - p_started_at)))::integer)
  )
  on conflict (room_code, started_at) do nothing
  returning id into v_match_id;

  if v_match_id is null then
    select id into v_match_id
    from public.match_results
    where room_code = p_room_code and started_at = p_started_at;
    return query select v_match_id, false;
    return;
  end if;

  for v_player in select value from jsonb_array_elements(p_players)
  loop
    v_user_id := (v_player ->> 'id')::uuid;
    v_role := v_player ->> 'role';
    if v_role not in ('wolf','villager','seer','witch','hunter','guard')
       or coalesce(length(v_player ->> 'name'), 0) < 1
       or length(v_player ->> 'name') > 32 then
      raise exception 'invalid_match_player';
    end if;
    v_team := case when v_role = 'wolf' then 'wolves' else 'village' end;
    v_won := v_team = p_winner;

    insert into public.match_result_players(
      match_id, user_id, display_name, role, team, won, alive_at_end
    ) values (
      v_match_id, v_user_id, v_player ->> 'name', v_role, v_team, v_won,
      coalesce((v_player ->> 'alive')::boolean, false)
    );

    insert into public.player_stats(user_id, games_played, wins, losses, updated_at)
    values (v_user_id, 1, case when v_won then 1 else 0 end,
            case when v_won then 0 else 1 end, now())
    on conflict (user_id) do update set
      games_played = public.player_stats.games_played + 1,
      wins = public.player_stats.wins + case when v_won then 1 else 0 end,
      losses = public.player_stats.losses + case when v_won then 0 else 1 end,
      updated_at = now();
  end loop;

  return query select v_match_id, true;
end;
$$;

revoke all on function public.record_lunaris_match(text,timestamptz,timestamptz,text,jsonb) from public, anon, authenticated;
grant execute on function public.record_lunaris_match(text,timestamptz,timestamptz,text,jsonb) to service_role;
