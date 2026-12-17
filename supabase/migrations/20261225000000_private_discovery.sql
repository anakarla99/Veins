begin;

-- Keep address-book entries separate from Veïns identities. Even an RPC
-- caller must own the WhatsApp contact for a new guest link.
create function public.require_saved_whatsapp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.pet_contacts c join public.requests r on r.requester_id = c.owner_id
    where r.id = new.request_id and c.id = new.contact_id and c.channel = 'WhatsApp'
      and r.requester_id = auth.uid() and r.sitter_id is null
  ) then raise exception 'Choose a saved WhatsApp contact'; end if;
  return new;
end $$;
create trigger require_saved_whatsapp before insert on public.guest_links
  for each row execute function public.require_saved_whatsapp();

-- Never silently redirect an earlier sit to an edited phone number.
create function public.detach_old_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.guest_links set contact_id = null where contact_id = old.id;
  return new;
end $$;
create trigger detach_old_phone after update of channel,handle on public.pet_contacts
  for each row when (old.channel <> new.channel or old.handle <> new.handle)
  execute function public.detach_old_phone();

-- No existing user is listed by default.
alter table public.profiles add column discoverable boolean not null default false;
create table public.neighbour_intros (
  sender uuid not null references public.profiles(id) on delete cascade,
  recipient uuid not null references public.profiles(id) on delete cascade,
  declined boolean not null default false,
  check (sender <> recipient),
  primary key (sender,recipient)
);
create unique index intro_pair on public.neighbour_intros
  (least(sender,recipient), greatest(sender,recipient));
alter table public.neighbour_intros enable row level security;
revoke all on public.neighbour_intros from public, anon, authenticated;

-- Only the caller's saved area is used. Work with rounded area centres,
-- never return coordinates, raw location text, photos or contact details.
create function public.nearby_neighbours()
returns table (person uuid, first_name text, distance_band text, relation text)
language sql stable security definer set search_path = '' as $$
  with candidates as (
    select p.id, split_part(btrim(p.display_name),' ',1) as first_part,
      i.sender, i.recipient,
      6371 * acos(least(1.0, greatest(-1.0,
        sin(radians(round(m.latitude * 100)/100)) * sin(radians(round(p.latitude * 100)/100)) +
        cos(radians(round(m.latitude * 100)/100)) * cos(radians(round(p.latitude * 100)/100)) *
        cos(radians((round(m.longitude * 100) - round(p.longitude * 100))/100))
      ))) as km
    from public.profiles m join public.profiles p on p.id <> m.id
    left join public.neighbour_intros i on (i.sender = m.id and i.recipient = p.id)
      or (i.sender = p.id and i.recipient = m.id)
    where m.id = auth.uid() and (p.discoverable or i.sender = m.id or i.recipient = m.id)
      and not coalesce(i.declined,false)
      and m.latitude between -90 and 90 and m.longitude between -180 and 180
      and p.latitude between -90 and 90 and p.longitude between -180 and 180
      and not exists (select 1 from public.connections c where c.status = 'accepted'
        and m.id in (c.inviter_id,c.invitee_id) and p.id in (c.inviter_id,c.invitee_id))
  )
  select id,
    case when first_part ~ '^[[:alpha:]À-ž''-]{1,35}$' then first_part else 'Neighbour' end,
    case when km < 2 then 'Within 2 km' when km < 5 then '2–5 km'
      when km < 10 then '5–10 km' else '10–15 km' end,
    case when recipient = auth.uid() then 'incoming'
      when sender = auth.uid() then 'sent' else 'nearby' end
  from candidates where km <= 15
  order by (sender is not null) desc, km, id limit 40
$$;

create function public.neighbour_intro(person_id uuid, choice text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if choice = 'ask' then
    if not exists (select 1 from public.nearby_neighbours() n
      where n.person = person_id and n.relation = 'nearby') then
      raise exception 'Neighbour unavailable';
    end if;
    insert into public.neighbour_intros(sender,recipient) values (me,person_id);
  elsif choice = 'withdraw' then
    delete from public.neighbour_intros where sender = me and recipient = person_id and not declined;
  elsif choice = 'decline' then
    update public.neighbour_intros set declined = true where sender = person_id and recipient = me;
  elsif choice = 'accept' then
    delete from public.neighbour_intros where sender = person_id and recipient = me and not declined;
    if not found then raise exception 'No pending invitation'; end if;
    insert into public.connections(inviter_id,invitee_id,status,accepted_at)
      values (person_id,me,'accepted',now()) on conflict do nothing;
  else
    raise exception 'Unknown choice';
  end if;
end $$;

-- Opting out also withdraws pending requests in both directions.
create function public.hide_from_discovery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.neighbour_intros where not declined and old.id in (sender,recipient);
  return new;
end $$;
create trigger hide_from_discovery after update on public.profiles
  for each row when ((old.discoverable and not new.discoverable)
    or old.latitude is distinct from new.latitude or old.longitude is distinct from new.longitude)
  execute function public.hide_from_discovery();

revoke all on function public.require_saved_whatsapp(), public.detach_old_phone(),
 public.hide_from_discovery(), public.nearby_neighbours(), public.neighbour_intro(uuid,text)
 from public, anon, authenticated;
grant execute on function public.nearby_neighbours(), public.neighbour_intro(uuid,text) to authenticated;
commit;
