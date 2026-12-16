-- Final production RLS hardening. This migration is not applied by the app.
begin;

revoke usage on schema public from anon;
revoke all on all tables in schema public from anon;

-- Defensive cleanup for every broad policy introduced during the demo.
drop policy if exists "development can read dogs" on public.dogs;
drop policy if exists "development can read requests" on public.requests;
drop policy if exists "development can create requests" on public.requests;
drop policy if exists "development can delete requests" on public.requests;
drop policy if exists "development can update requests" on public.requests;
drop policy if exists "development can read request dogs" on public.request_dogs;
drop policy if exists "development can create request dogs" on public.request_dogs;
drop policy if exists "development can delete request dogs" on public.request_dogs;
drop policy if exists "development can read checkins" on public.checkins;
drop policy if exists "development can create checkins" on public.checkins;
drop policy if exists "development can update dog care" on public.dogs;
drop policy if exists "development can read notifications" on public.notifications;
drop policy if exists "development can create notifications" on public.notifications;

-- A profile's email is private. Browser clients can read only their own row.
drop policy "people can read their profile, request counterparts, and connections" on public.profiles;
create policy "people can read only their own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

-- Server-owned view deliberately exposes only display names and areas, never
-- email, and only for a request participant or accepted connection.
create view public.visible_profiles
  with (security_invoker = false)
as
select p.id, p.display_name, p.village_or_area
from public.profiles p
where p.id <> auth.uid()
  and (
    exists (
      select 1 from public.requests r
      where auth.uid() in (r.requester_id, r.sitter_id)
        and p.id in (r.requester_id, r.sitter_id)
    )
    or exists (
      select 1 from public.connections c
      where c.status = 'accepted'
        and auth.uid() in (c.inviter_id, c.invitee_id)
        and p.id in (c.inviter_id, c.invitee_id)
    )
  );
grant select on public.visible_profiles to authenticated;

commit;
