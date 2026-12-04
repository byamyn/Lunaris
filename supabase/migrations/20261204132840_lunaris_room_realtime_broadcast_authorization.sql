-- Permit authenticated members of a live room to receive server-originated
-- forest movement broadcasts. Clients do not receive permission to publish
-- into room channels; only the Edge Function uses the service role to send.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.can_receive_lunaris_room_broadcast()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_presence as rp
    where rp.user_id = (select auth.uid())
      and rp.room_code = substring((select realtime.topic()) from 6)
      and rp.expires_at > now()
  );
$$;

revoke all on function private.can_receive_lunaris_room_broadcast() from public, anon;
grant execute on function private.can_receive_lunaris_room_broadcast() to authenticated;

create policy "Room members can receive forest broadcasts"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and (select private.can_receive_lunaris_room_broadcast())
);
