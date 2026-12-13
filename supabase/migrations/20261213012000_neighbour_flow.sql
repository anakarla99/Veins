begin;

alter table public.dogs add column if not exists care_details text not null default '';

update public.dogs set care_details = case name
  when 'Bruno' then 'Two walks a day, fresh water, and dinner at 18:00.'
  when 'Luna' then 'Keep her close on walks and give her quiet time after lunch.'
  when 'Kira' then 'A short morning walk, play in the afternoon, and dinner at 18:00.'
  else care_details
end
where owner_id = '00000000-0000-4000-8000-000000000001';

grant update on public.requests to anon, authenticated;
grant insert on public.checkins to anon, authenticated;

create policy "development can update requests" on public.requests
  for update to anon, authenticated using (true) with check (true);
create policy "development can create checkins" on public.checkins
  for insert to anon, authenticated with check (true);

commit;
