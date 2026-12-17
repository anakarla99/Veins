begin;

-- Keep the existing pet IDs, care cards and sit history.
alter table public.dogs add column if not exists species text not null default 'Dog'
  check (species in ('Dog','Cat','Rabbit','Bird','Fish','Hamster','Guinea pig','Turtle','Reptile','Other'));

-- A private address book, not an account, invitation or grant of access.
create table public.pet_contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  channel text not null check (channel in ('WhatsApp','Telegram')),
  handle text not null,
  check ((channel = 'WhatsApp' and handle ~ '^[1-9][0-9]{6,14}$')
      or (channel = 'Telegram' and handle ~ '^[a-z][a-z0-9_]{4,31}$')),
  unique (owner_id, channel, handle)
);
alter table public.pet_contacts enable row level security;
revoke all on public.pet_contacts from anon, authenticated;
grant select, delete, insert (name, channel, handle), update (name, channel, handle)
  on public.pet_contacts to authenticated;
create policy "only owners manage their private contacts" on public.pet_contacts
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

commit;
