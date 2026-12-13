begin;

-- Temporary development access while authentication is deferred. Replace these
-- policies with participant-scoped auth policies before production use.
create policy "development can read owners" on public.owners for select to anon, authenticated using (true);
create policy "development can read dogs" on public.dogs for select to anon, authenticated using (true);
create policy "development can read neighbours" on public.neighbours for select to anon, authenticated using (true);
create policy "development can read requests" on public.requests for select to anon, authenticated using (true);
create policy "development can create requests" on public.requests for insert to anon, authenticated with check (true);
create policy "development can delete requests" on public.requests for delete to anon, authenticated using (true);
create policy "development can read request dogs" on public.request_dogs for select to anon, authenticated using (true);
create policy "development can create request dogs" on public.request_dogs for insert to anon, authenticated with check (true);
create policy "development can delete request dogs" on public.request_dogs for delete to anon, authenticated using (true);
create policy "development can read checkins" on public.checkins for select to anon, authenticated using (true);

commit;
