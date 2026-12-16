-- Veins authentication cut-over.
-- Existing seed UUIDs cannot be valid Google identities, so this deliberately
-- removes demo application data. Profiles are re-seeded truthfully by the
-- auth.users trigger as each real person first signs in with Google.
begin;

delete from public.notifications;
delete from public.ratings;
delete from public.checkins;
delete from public.request_dogs;
delete from public.requests;
delete from public.dogs;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  email text not null,
  village_or_area text,
  created_at timestamptz not null default now()
);

-- Preserve any pre-existing real Auth accounts; demo rows were removed above.
insert into public.profiles (id, display_name, email)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', split_part(email, '@', 1)),
  email
from auth.users
on conflict (id) do nothing;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Repoint the child tables before retiring the old identity tables.
alter table public.dogs
  drop constraint dogs_owner_id_fkey,
  add constraint dogs_owner_id_fkey
    foreign key (owner_id) references public.profiles (id) on delete cascade;

alter table public.requests
  drop constraint requests_owner_id_fkey,
  drop constraint requests_neighbour_id_fkey;

alter table public.requests
  rename column owner_id to requester_id;

alter table public.requests
  rename column neighbour_id to sitter_id;

alter table public.requests
  add constraint requests_requester_id_fkey
    foreign key (requester_id) references public.profiles (id) on delete cascade,
  add constraint requests_sitter_id_fkey
    foreign key (sitter_id) references public.profiles (id) on delete cascade;

alter table public.request_dogs
  drop constraint request_dogs_request_id_owner_id_fkey,
  drop constraint request_dogs_dog_id_owner_id_fkey;

alter table public.request_dogs
  rename column owner_id to requester_id;

-- The composite guard remains: a request can contain only its requester's dogs.
alter table public.request_dogs
  add constraint request_dogs_request_id_requester_id_fkey
    foreign key (request_id, requester_id)
    references public.requests (id, requester_id) on delete cascade,
  add constraint request_dogs_dog_id_requester_id_fkey
    foreign key (dog_id, requester_id)
    references public.dogs (id, owner_id);

drop table public.owners;
drop table public.neighbours;

alter table public.profiles enable row level security;

revoke all on public.profiles, public.dogs, public.requests, public.request_dogs,
  public.checkins, public.ratings, public.notifications from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles, public.dogs, public.requests, public.request_dogs,
  public.checkins, public.ratings, public.notifications to authenticated;
grant insert, update, delete on public.dogs, public.requests, public.request_dogs,
  public.checkins, public.notifications to authenticated;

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

create policy "people can read their profile and request counterparts" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or exists (
      select 1 from public.requests
      where auth.uid() in (requester_id, sitter_id)
        and profiles.id in (requester_id, sitter_id)
    )
  );
create policy "people can update their own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- The directory intentionally exposes no email address. The view owner is
-- created by the migration role, so it can expose these three public fields
-- while profiles itself remains RLS-scoped.
create view public.profile_directory as
  select id, display_name, village_or_area from public.profiles;
grant select on public.profile_directory to authenticated;

create policy "people can read dogs in their requests" on public.dogs
  for select to authenticated using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.request_dogs
      join public.requests on requests.id = request_dogs.request_id
      where request_dogs.dog_id = dogs.id
        and auth.uid() in (requests.requester_id, requests.sitter_id)
    )
  );
create policy "people can manage their own dogs" on public.dogs
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "participants can read requests" on public.requests
  for select to authenticated using (auth.uid() in (requester_id, sitter_id));
create policy "requesters can create requests" on public.requests
  for insert to authenticated with check (requester_id = auth.uid());
create policy "requesters can cancel requests" on public.requests
  for delete to authenticated using (requester_id = auth.uid());
create policy "sitters can answer pending requests" on public.requests
  for update to authenticated using (sitter_id = auth.uid() and status = 'pending')
  with check (sitter_id = auth.uid());

create policy "participants can read request dogs" on public.request_dogs
  for select to authenticated using (
    exists (select 1 from public.requests where id = request_id and auth.uid() in (requester_id, sitter_id))
  );
create policy "requesters can attach their dogs" on public.request_dogs
  for insert to authenticated with check (requester_id = auth.uid());
create policy "requesters can detach their dogs" on public.request_dogs
  for delete to authenticated using (requester_id = auth.uid());

create policy "participants can read checkins" on public.checkins
  for select to authenticated using (
    exists (select 1 from public.requests where id = request_id and auth.uid() in (requester_id, sitter_id))
  );
create policy "accepted sitters can add checkins" on public.checkins
  for insert to authenticated with check (
    exists (select 1 from public.requests where id = request_id and sitter_id = auth.uid() and status = 'accepted')
  );

create policy "participants can read notifications" on public.notifications
  for select to authenticated using (
    exists (select 1 from public.requests where id = request_id and auth.uid() in (requester_id, sitter_id))
  );
create policy "participants can record notifications" on public.notifications
  for insert to authenticated with check (
    exists (select 1 from public.requests where id = request_id and auth.uid() in (requester_id, sitter_id))
  );

commit;
