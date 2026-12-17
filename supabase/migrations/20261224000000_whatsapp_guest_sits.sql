begin;

-- Keep one request/check-in history. A guest has no profile or account.
alter table public.requests
  alter column sitter_id drop not null,
  add column guest_name text,
  add constraint sitter_or_guest check (
    (sitter_id is not null and guest_name is null) or
    (sitter_id is null and guest_name is not null and length(btrim(guest_name)) between 1 and 80)
  );

-- Keep capabilities out of the requests Realtime publication.
create table public.guest_links (
  request_id uuid primary key references public.requests(id) on delete cascade,
  token uuid unique not null default gen_random_uuid(),
  contact_id uuid references public.pet_contacts(id) on delete set null
);
alter table public.guest_links enable row level security;
revoke all on public.guest_links from public, anon, authenticated;
grant select on public.guest_links to authenticated;
create policy "owner can reshare an active link" on public.guest_links for select
to authenticated using (exists (
  select 1 from public.requests r where r.id = request_id and r.requester_id = (select auth.uid())
  and r.status in ('pending','accepted') and r."end" > now()
));

create function public.create_guest_sit(
  guest_label text, contact uuid, starts timestamptz, ends timestamptz, pets uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sit uuid;
  label text := btrim(guest_label);
begin
  if me is null or starts <= now() or ends <= starts or ends > starts + interval '1 day'
     or not isfinite(starts) or not isfinite(ends) or coalesce(cardinality(pets),0) = 0 then
    raise exception 'Invalid sit';
  end if;
  if contact is not null then
    select c.name into strict label from public.pet_contacts c
      where c.id = contact and c.owner_id = me and c.channel = 'WhatsApp';
  end if;
  if (select count(*) from public.dogs d where d.owner_id = me and d.id = any(pets)
      and btrim(d.care_details) <> '') <> cardinality(pets) then
    raise exception 'Check selected pets and care details';
  end if;
  insert into public.requests (requester_id, guest_name, "start", "end")
    values (me, label, starts, ends) returning id into sit;
  insert into public.request_dogs(request_id, dog_id, requester_id)
    select sit, pet, me from unnest(pets) as pet;
  insert into public.guest_links(request_id, contact_id) values (sit, contact);
  return sit;
end $$;

-- The bearer can only see pet names, species, times and status for this sit.
-- No phone, account, address, care instructions or previous messages.
create function public.guest_sit(link_token uuid, action text, note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  sit public.requests%rowtype;
begin
  select r.* into sit from public.guest_links l join public.requests r on r.id = l.request_id
    where l.token = link_token and r.sitter_id is null for update of r;
  if not found or sit."end" <= now() or sit.status not in ('pending','accepted') then
    return null;
  end if;

  if action in ('accepted','declined') and sit.status = 'pending' then
    update public.requests set status = action::public.request_status where id = sit.id returning * into sit;
  elsif action = 'checkin' and sit.status = 'accepted' and sit."start" <= now()
      and length(btrim(coalesce(note,''))) between 1 and 240 then
    if (select count(*) from public.checkins where request_id = sit.id) >= 50 then
      raise exception 'Update limit reached';
    end if;
    insert into public.checkins(request_id,message) values (sit.id,btrim(note));
  elsif action is distinct from 'view' then
    raise exception 'Action unavailable';
  end if;

  return jsonb_build_object('status',sit.status,'start',sit."start",'end',sit."end",
    'pets',(select jsonb_agg(jsonb_build_object('name',d.name,'species',d.species) order by d.name)
      from public.request_dogs rd join public.dogs d on d.id = rd.dog_id where rd.request_id = sit.id));
end $$;

-- Revoke even an accepted guest link without changing the registered sitter rules.
create function public.revoke_guest_sit(sit uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.requests set status = 'cancelled'
    where id = sit and requester_id = auth.uid() and sitter_id is null
      and status in ('pending','accepted') and "end" > now();
  return found;
end $$;

revoke all on function public.create_guest_sit(text,uuid,timestamptz,timestamptz,uuid[]),
  public.revoke_guest_sit(uuid), public.guest_sit(uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_guest_sit(text,uuid,timestamptz,timestamptz,uuid[]),
  public.revoke_guest_sit(uuid) to authenticated;
grant execute on function public.guest_sit(uuid,text,text) to anon, authenticated;

commit;
