-- Add profile photo frames as a distinct vault asset category.
alter table public.asset_catalog
  drop constraint if exists asset_catalog_category_check;

alter table public.asset_catalog
  add constraint asset_catalog_category_check
  check (category in ('avatar', 'cover', 'avatar_frame', 'role', 'background'));
