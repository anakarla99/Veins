begin;

create type public.request_status as enum ('pending', 'accepted', 'declined', 'done');

create table public.owners (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.dogs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (id),
  name text not null,
  unique (id, owner_id)
);

create table public.neighbours (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (id),
  neighbour_id uuid not null references public.neighbours (id),
  "start" timestamptz not null,
  "end" timestamptz not null,
  status public.request_status not null default 'pending',
  check ("end" > "start"),
  unique (id, owner_id)
);

create table public.request_dogs (
  request_id uuid not null,
  dog_id uuid not null,
  owner_id uuid not null,
  primary key (request_id, dog_id),
  foreign key (request_id, owner_id) references public.requests (id, owner_id) on delete cascade,
  foreign key (dog_id, owner_id) references public.dogs (id, owner_id)
);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create table public.ratings (
  request_id uuid primary key references public.requests (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  thanks text
);

alter table public.owners enable row level security;
alter table public.dogs enable row level security;
alter table public.neighbours enable row level security;
alter table public.requests enable row level security;
alter table public.request_dogs enable row level security;
alter table public.checkins enable row level security;
alter table public.ratings enable row level security;

commit;
