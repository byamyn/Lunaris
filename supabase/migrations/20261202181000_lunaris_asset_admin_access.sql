-- Restrict Lunaris asset administration to the initial owner account.
grant select, insert, update, delete on public.asset_catalog to authenticated;

create policy "Lunaris admin can read all asset catalog rows"
  on public.asset_catalog
  for select
  to authenticated
  using (auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);

create policy "Lunaris admin can manage asset catalog"
  on public.asset_catalog
  for all
  to authenticated
  using (auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid)
  with check (auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);

create policy "Lunaris admin can upload asset files"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'lunaris-assets' and auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);

create policy "Lunaris admin can update asset files"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'lunaris-assets' and auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid)
  with check (bucket_id = 'lunaris-assets' and auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);

create policy "Lunaris admin can delete asset files"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'lunaris-assets' and auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);
