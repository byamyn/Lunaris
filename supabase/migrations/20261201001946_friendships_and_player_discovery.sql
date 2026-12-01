-- Friend relationships and public player discovery for Lunaris.
-- All relationship reads and writes are mediated by the authenticated server API.
create table if not exists public.friendships (
  user_low uuid not null references auth.users(id) on delete cascade,
  user_high uuid not null references auth.users(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_low, user_high),
  constraint friendships_ordered_users check (user_low < user_high),
  constraint friendships_requester_in_pair check (requested_by = user_low or requested_by = user_high)
);
create index if not exists friendships_low_status_idx on public.friendships(user_low, status);
create index if not exists friendships_high_status_idx on public.friendships(user_high, status);
alter table public.friendships enable row level security;
revoke all on table public.friendships from anon, authenticated;
grant select, insert, update, delete on table public.friendships to service_role;

-- Create a minimal discoverable profile for every new auth identity.
create or replace function public.create_lunaris_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, 'Player'), '@', 1)), '[[:cntrl:]]', '', 'g');
  v_name := btrim(regexp_replace(v_name, '\\s+', ' ', 'g'));
  if char_length(v_name) < 2 then v_name := 'Player'; end if;
  if char_length(v_name) > 32 then v_name := left(v_name, 32); end if;
  insert into public.profiles(id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_lunaris_profile on auth.users;
create trigger on_auth_user_created_lunaris_profile
after insert on auth.users
for each row execute function public.create_lunaris_profile();

insert into public.profiles(id, display_name)
select u.id,
  case
    when char_length(btrim(coalesce(u.raw_user_meta_data ->> 'display_name', split_part(coalesce(u.email, 'Player'), '@', 1)))) between 2 and 32
    then btrim(coalesce(u.raw_user_meta_data ->> 'display_name', split_part(coalesce(u.email, 'Player'), '@', 1)))
    else 'Player'
  end
from auth.users u
on conflict (id) do nothing;
