-- Companies and their users. Every user belongs to one company; a company can have several users.
-- Signing up creates the company and makes the new user its first member (trigger on auth.users).
-- Positions and candidates belong to a company, and RLS lets a user reach only their own company's
-- rows: the app talks to the database with the signed-in user's token, so the database itself keeps
-- companies apart.

drop table if exists public.candidates;
drop table if exists public.positions;
drop table if exists public.company;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  plataformas text[] not null default '{}',
  creada timestamptz not null default now()
);

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  nombre text not null default '',
  rol text not null default 'recruiter',
  creado timestamptz not null default now()
);
create index members_company on public.members (company_id);

-- The signed-in user's company. Security definer so policies can read members without recursion.
create function public.mi_empresa() returns uuid
language sql stable security definer set search_path = ''
as $$ select company_id from public.members where user_id = (select auth.uid()) $$;
revoke execute on function public.mi_empresa() from public, anon;
grant execute on function public.mi_empresa() to authenticated;

create table public.positions (
  company_id uuid not null default public.mi_empresa() references public.companies (id) on delete cascade,
  id text not null,
  orden integer not null,
  titulo text not null,
  departamento text,
  ubicacion text,
  fuente text,
  requisitos_estado text,
  creada timestamptz,
  datos jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (company_id, id)
);

create table public.candidates (
  company_id uuid not null default public.mi_empresa(),
  position_id text not null,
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
  primary key (company_id, position_id, id),
  foreign key (company_id, position_id) references public.positions (company_id, id) on delete cascade
);
create index candidates_position_orden on public.candidates (company_id, position_id, orden);

alter table public.companies enable row level security;
alter table public.members enable row level security;
alter table public.positions enable row level security;
alter table public.candidates enable row level security;

create policy "own company: read" on public.companies for select to authenticated
  using (id = (select public.mi_empresa()));
create policy "own company: update" on public.companies for update to authenticated
  using (id = (select public.mi_empresa())) with check (id = (select public.mi_empresa()));

create policy "own company: members" on public.members for select to authenticated
  using (company_id = (select public.mi_empresa()));

create policy "own company: positions" on public.positions for all to authenticated
  using (company_id = (select public.mi_empresa())) with check (company_id = (select public.mi_empresa()));

create policy "own company: candidates" on public.candidates for all to authenticated
  using (company_id = (select public.mi_empresa())) with check (company_id = (select public.mi_empresa()));

-- Sign-up: user_metadata { nombre, empresa } → a new company with this user as its first member.
create function public.al_registrarse() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  nueva uuid;
begin
  insert into public.companies (nombre)
    values (coalesce(nullif(trim(new.raw_user_meta_data ->> 'empresa'), ''), split_part(new.email, '@', 2)))
    returning id into nueva;
  insert into public.members (user_id, company_id, nombre)
    values (new.id, nueva, coalesce(trim(new.raw_user_meta_data ->> 'nombre'), ''));
  return new;
end;
$$;
revoke execute on function public.al_registrarse() from public, anon, authenticated;

create trigger al_registrarse after insert on auth.users
  for each row execute function public.al_registrarse();
