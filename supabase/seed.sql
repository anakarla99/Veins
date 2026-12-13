-- Replace every {{DEMO_EMAIL}} below with the DEMO_EMAIL value from .env.local
-- before running this file in Supabase SQL Editor.
begin;

insert into public.owners (id, name, email)
values ('00000000-0000-4000-8000-000000000001', 'Pere', '{{DEMO_EMAIL}}')
on conflict (id) do update set email = excluded.email;

insert into public.dogs (id, owner_id, name, care_details) values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Bruno', 'Two walks a day, fresh water, and dinner at 18:00.'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Luna', 'Keep her close on walks and give her quiet time after lunch.'),
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Kira', 'A short morning walk, play in the afternoon, and dinner at 18:00.')
on conflict (id) do update set care_details = excluded.care_details;

insert into public.neighbours (id, name, email) values
  ('00000000-0000-4000-8000-000000000005', 'Marta', '{{DEMO_EMAIL}}'),
  ('00000000-0000-4000-8000-000000000006', 'Jordi', '{{DEMO_EMAIL}}'),
  ('00000000-0000-4000-8000-000000000007', 'Carme', '{{DEMO_EMAIL}}')
on conflict (id) do update set email = excluded.email;

commit;
