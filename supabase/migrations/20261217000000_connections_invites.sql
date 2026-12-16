-- Invite-only neighbour connections. This migration is not applied by the app.
begin;

create type public.connection_status as enum ('pending', 'accepted');

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid references public.profiles (id) on delete cascade,
  status public.connection_status not null default 'pending',
  invite_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (inviter_id <> invitee_id),
  check (
    (status = 'pending' and invitee_id is null and accepted_at is null)
    or (status = 'accepted' and invitee_id is not null and accepted_at is not null)
  )
);

create unique index connections_accepted_pair_unique
  on public.connections (least(inviter_id, invitee_id), greatest(inviter_id, invitee_id))
  where invitee_id is not null;

alter table public.connections enable row level security;
grant select, insert on public.connections to authenticated;

create policy "people can read their connections" on public.connections
  for select to authenticated using (auth.uid() in (inviter_id, invitee_id));
create policy "people can create their own invites" on public.connections
  for insert to authenticated with check (
    inviter_id = auth.uid()
    and invitee_id is null
    and status = 'pending'
  );

-- Redeeming is atomic: exactly one signed-in person can consume a token.
create function public.redeem_connection_invite(token uuid)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  connection_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  update public.connections
  set invitee_id = auth.uid(), status = 'accepted', accepted_at = now()
  where invite_token = token
    and status = 'pending'
    and invitee_id is null
    and inviter_id <> auth.uid()
  returning id into connection_id;

  if connection_id is null then
    raise exception 'This invite is invalid, already used, or belongs to you';
  end if;
  return connection_id;
end;
$$;

revoke all on function public.redeem_connection_invite(uuid) from public;
grant execute on function public.redeem_connection_invite(uuid) to authenticated;

-- Retire the open directory: profiles are visible only to their owner,
-- request participants, and accepted connections.
drop view if exists public.profile_directory;
drop policy "people can read their profile and request counterparts" on public.profiles;
create policy "people can read their profile, request counterparts, and connections" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or exists (
      select 1 from public.requests
      where auth.uid() in (requester_id, sitter_id)
        and profiles.id in (requester_id, sitter_id)
    )
    or exists (
      select 1 from public.connections
      where status = 'accepted'
        and auth.uid() in (inviter_id, invitee_id)
        and profiles.id in (inviter_id, invitee_id)
    )
  );

commit;
