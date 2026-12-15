begin;

grant update on public.dogs to anon, authenticated;

create policy "development can update dog care"
  on public.dogs
  for update
  to anon, authenticated
  using (true)
  with check (true);

commit;
