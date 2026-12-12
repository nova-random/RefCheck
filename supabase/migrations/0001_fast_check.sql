-- Fast check: positions, their candidates and the company using the app.
-- Each row keeps the app's whole object in `datos` (so nothing is lost when the app adds fields);
-- the other columns repeat what's useful to read and filter in the Supabase dashboard.
-- Only the server touches these tables, with the service role key: RLS is on with no policies,
-- so the public (anon / publishable) key can read or write nothing.

create table public.company (
  id smallint primary key default 1 check (id = 1),
  nombre text not null,
  plataformas text[] not null default '{}',
  actualizado timestamptz not null default now()
);

create table public.positions (
  id text primary key,
  orden integer not null,
  titulo text not null,
  departamento text,
  ubicacion text,
  fuente text,
  requisitos_estado text,
  creada timestamptz,
  datos jsonb not null,
  actualizado timestamptz not null default now()
);

create table public.candidates (
  position_id text not null references public.positions (id) on delete cascade,
  id text not null,
  orden integer not null,
  nombre text not null,
  estado text not null,
  fuente text,
  veredicto text,
  creado timestamptz,
  comprobado timestamptz,
  datos jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (position_id, id)
);

create index candidates_position_orden on public.candidates (position_id, orden);

alter table public.company enable row level security;
alter table public.positions enable row level security;
alter table public.candidates enable row level security;
