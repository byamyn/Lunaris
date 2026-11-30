-- Only the trusted server-side service role may access room snapshots.
grant select, insert, update, delete on table public.room_snapshots to service_role;
