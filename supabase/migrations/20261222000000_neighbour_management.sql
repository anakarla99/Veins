begin;

-- Keep the request and its dogs in history after cancellation.
alter type public.request_status add value if not exists 'cancelled';
revoke update on public.requests from authenticated;
grant update (status, completed_at) on public.requests to authenticated;
drop policy if exists "owners can cancel pending" on public.requests;
create policy "owners can cancel pending" on public.requests
  for update to authenticated
  using (requester_id = auth.uid() and status = 'pending')
  with check (requester_id = auth.uid() and status::text = 'cancelled' and completed_at is null);

-- Only allow deletion for rollback of pending request creation.
alter policy "requesters can cancel requests" on public.requests
  using (requester_id = auth.uid() and status = 'pending');

-- Either participant may disconnect; only the inviter can revoke an unused link.
grant delete on public.connections to authenticated;
drop policy if exists "participants can disconnect" on public.connections;
create policy "participants can disconnect" on public.connections
  for delete to authenticated using (auth.uid() in (inviter_id, invitee_id));

alter policy "requesters can create requests" on public.requests
  with check (requester_id = auth.uid() and status = 'pending' and exists (
    select 1 from public.connections c where c.status = 'accepted' and
      ((c.inviter_id = requester_id and c.invitee_id = sitter_id)
       or (c.invitee_id = requester_id and c.inviter_id = sitter_id))
  ));

-- Cancelled sits don't give sitters access to care instructions.
alter policy "people can read dogs in their requests" on public.dogs
  using (owner_id = auth.uid() or exists (
    select 1 from public.request_dogs rd join public.requests r on r.id = rd.request_id
    where rd.dog_id = dogs.id and r.sitter_id = auth.uid()
      and r.status::text <> 'cancelled'
  ));

-- Small, re-encoded thumbnails only. No public image bucket.
alter table public.profiles add column if not exists avatar text
  check (octet_length(avatar) <= 65536 and avatar ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$');

create or replace view public.visible_profiles with (security_invoker = false) as
select p.id, p.display_name,
       case when linked then p.village_or_area end as village_or_area,
       case when linked then p.latitude end as latitude,
       case when linked then p.longitude end as longitude,
       case when linked then p.avatar end as avatar
from public.profiles p
cross join lateral (select exists (
  select 1 from public.connections c
  where c.status = 'accepted' and auth.uid() in (c.inviter_id, c.invitee_id)
    and p.id in (c.inviter_id, c.invitee_id)
) as linked) access_check
where p.id <> auth.uid() and (linked or exists (
  select 1 from public.requests r
  where auth.uid() in (r.requester_id, r.sitter_id)
    and p.id in (r.requester_id, r.sitter_id)
));
grant select on public.visible_profiles to authenticated;

-- Supabase Realtime respects the existing participant SELECT policies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'requests') then
    alter publication supabase_realtime add table public.requests;
  end if;
end $$;

commit;
