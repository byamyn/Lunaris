-- A position must be either fully absent or contain both bounded coordinates.
alter table public.room_presence
  drop constraint if exists room_presence_position_bounds;

alter table public.room_presence
  add constraint room_presence_position_bounds
  check (
    (x is null and y is null)
    or (
      x is not null and y is not null
      and x >= 0 and x <= 1672
      and y >= 0 and y <= 941
    )
  );
