begin;

-- Supabase exposes RLS policies only after the API roles also have table
-- privileges. These grants match the intentionally open development policies.
grant usage on schema public to anon, authenticated;
grant select on public.owners, public.dogs, public.neighbours, public.requests, public.request_dogs, public.checkins to anon, authenticated;
grant insert, delete on public.requests, public.request_dogs to anon, authenticated;

commit;
