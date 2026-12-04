-- Timestamp the last accepted position update for rate and movement validation.
alter table public.room_presence
  add column if not exists position_updated_at timestamptz;
