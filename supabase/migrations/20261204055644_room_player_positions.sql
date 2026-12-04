-- Store player coordinates for the forest map. Position is server-managed.
alter table public.room_presence
  add column if not exists x double precision,
  add column if not exists y double precision;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.room_presence'::regclass
      and conname = 'room_presence_position_bounds'
  ) then
    alter table public.room_presence
      add constraint room_presence_position_bounds
      check (
        (x is null or (x >= 0 and x <= 1672))
        and (y is null or (y >= 0 and y <= 941))
      );
  end if;
end
$$;
