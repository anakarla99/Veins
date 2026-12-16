-- Run in Supabase SQL Editor only after all migrations.
-- Substitute two different profile UUIDs. This runs in a transaction and rolls back.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '{{PROFILE_A_UUID}}', true);

do $$
begin
  if exists (select 1 from public.profiles where id = '{{PROFILE_B_UUID}}'::uuid) then
    raise exception 'RLS failure: account A read account B profile';
  end if;
  if exists (select 1 from public.dogs where owner_id = '{{PROFILE_B_UUID}}'::uuid) then
    raise exception 'RLS failure: account A read account B dogs';
  end if;
  if exists (
    select 1 from public.requests
    where requester_id = '{{PROFILE_B_UUID}}'::uuid
       or sitter_id = '{{PROFILE_B_UUID}}'::uuid
  ) then
    raise exception 'RLS failure: account A read account B requests';
  end if;
  if exists (
    select 1 from public.checkins c
    join public.requests r on r.id = c.request_id
    where r.requester_id = '{{PROFILE_B_UUID}}'::uuid
       or r.sitter_id = '{{PROFILE_B_UUID}}'::uuid
  ) then
    raise exception 'RLS failure: account A read account B check-ins';
  end if;
  if exists (
    select 1 from public.connections
    where inviter_id = '{{PROFILE_B_UUID}}'::uuid
       or invitee_id = '{{PROFILE_B_UUID}}'::uuid
  ) then
    raise exception 'RLS failure: account A read account B connections';
  end if;
end;
$$;

rollback;
