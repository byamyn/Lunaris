-- Guest identities are server-generated strings until the real sign-in UI ships.
-- The snapshot table is private and writable only by the trusted service-role server.
alter table public.room_snapshots drop constraint if exists room_snapshots_owner_id_fkey;
alter table public.room_snapshots alter column owner_id type text using owner_id::text;
