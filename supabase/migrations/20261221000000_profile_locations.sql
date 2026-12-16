-- Store an optional Google-selected location for area matching and distance.
begin;

alter table public.profiles
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists google_place_id text;

drop view if exists public.visible_profiles;
create view public.visible_profiles
  with (security_invoker = false)
as
select p.id, p.display_name, p.village_or_area, p.latitude, p.longitude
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
