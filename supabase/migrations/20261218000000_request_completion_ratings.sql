-- Completion and feedback lifecycle. This migration is not applied by the app.
begin;

alter table public.requests
  add column completed_at timestamptz,
  add constraint requests_completed_at_matches_status
    check ((status = 'done') = (completed_at is not null));

grant insert on public.ratings to authenticated;

drop policy "sitters can answer pending requests" on public.requests;
create policy "sitters can answer pending requests" on public.requests
  for update to authenticated
  using (sitter_id = auth.uid() and status = 'pending')
  with check (
    sitter_id = auth.uid()
    and status in ('accepted', 'declined')
    and completed_at is null
  );
create policy "accepted sitters can complete requests" on public.requests
  for update to authenticated
  using (sitter_id = auth.uid() and status = 'accepted')
  with check (
    sitter_id = auth.uid()
    and status = 'done'
    and completed_at is not null
  );

create policy "participants can read ratings" on public.ratings
  for select to authenticated using (
    exists (
      select 1 from public.requests
      where requests.id = ratings.request_id
        and auth.uid() in (requests.requester_id, requests.sitter_id)
    )
  );
create policy "requesters can leave one rating after completion" on public.ratings
  for insert to authenticated with check (
    exists (
      select 1 from public.requests
      where requests.id = ratings.request_id
        and requests.requester_id = auth.uid()
        and requests.status = 'done'
        and requests.completed_at is not null
    )
  );

commit;
