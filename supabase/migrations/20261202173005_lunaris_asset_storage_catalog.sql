-- Lunaris shared visual assets: public read, administrator-managed writes.
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'lunaris-assets',
  'lunaris-assets',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif']::text[]
);

create table public.asset_catalog (
  id uuid primary key default gen_random_uuid(),
  category text not null
    check (category in ('avatar', 'cover', 'role', 'background')),
  asset_key text not null unique,
  storage_path text not null unique,
  title text,
  event_slug text,
  event_starts_at timestamptz,
  event_ends_at timestamptz,
  is_active boolean not null default true,
  display_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_event_dates_valid
    check (event_ends_at is null or event_starts_at is null or event_ends_at > event_starts_at),
  constraint asset_event_category_valid
    check (event_slug is null or category in ('avatar', 'cover'))
);

create index asset_catalog_category_active_order_idx
  on public.asset_catalog (category, is_active, display_order);

create index asset_catalog_event_slug_idx
  on public.asset_catalog (event_slug)
  where event_slug is not null;

alter table public.asset_catalog enable row level security;

grant select on public.asset_catalog to anon, authenticated;

create policy "Public can read currently available Lunaris assets"
  on public.asset_catalog
  for select
  to anon, authenticated
  using (
    is_active = true
    and (event_starts_at is null or event_starts_at <= now())
    and (event_ends_at is null or event_ends_at > now())
  );

create policy "Public can view Lunaris asset files"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'lunaris-assets');
