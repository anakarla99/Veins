begin;

alter table public.owners add column if not exists email text;
alter table public.neighbours add column if not exists email text;

update public.owners
set email = 'caballeroanakarla@gmail.com'
where id = '00000000-0000-4000-8000-000000000001';

update public.neighbours
set email = 'caballeroanakarla@gmail.com'
where id = '00000000-0000-4000-8000-000000000005';

commit;
