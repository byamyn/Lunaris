-- Server-side speed limiting for player movement uses a distance "credit" (token bucket)
-- stored next to the last accepted position. Additive and safe to run on a live database.
alter table public.room_presence
  add column if not exists move_credit double precision not null default 120;
