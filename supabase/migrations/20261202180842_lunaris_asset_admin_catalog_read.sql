-- Allow the designated administrator to view inactive and scheduled catalog entries.
create policy "Lunaris admin can read all asset catalog rows"
  on public.asset_catalog
  for select
  to authenticated
  using (auth.uid() = '5f35df22-d927-4048-bbc7-988b452647c8'::uuid);
