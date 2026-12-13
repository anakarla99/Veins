begin;

alter table public.owners add column if not exists email text;
alter table public.neighbours add column if not exists email text;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  type text not null check (type in ('request_created', 'request_accepted', 'request_declined')),
  recipient text not null,
  sent_at timestamptz not null default now(),
  status text not null check (status in ('sent', 'failed'))
);

alter table public.notifications enable row level security;

grant select, insert on public.notifications to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'development can read notifications'
  ) then
    create policy "development can read notifications"
      on public.notifications for select
      to anon, authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'development can create notifications'
  ) then
    create policy "development can create notifications"
      on public.notifications for insert
      to anon, authenticated
      with check (true);
  end if;
end
$$;

commit;
