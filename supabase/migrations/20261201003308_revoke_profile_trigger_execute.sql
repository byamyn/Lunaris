-- The profile trigger is invoked by auth.users inserts; clients must not call it directly.
revoke all on function public.create_lunaris_profile() from public, anon, authenticated;
