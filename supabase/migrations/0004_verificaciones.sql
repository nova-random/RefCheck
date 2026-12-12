-- Verifications already done, reused across CVs and companies (src/lib/cache-verificaciones.ts).
-- Key: person | company | type of claim | what the CV says (normalised). Only the server reads and
-- writes it, with the service role key: RLS is on with no policies, so no user token can reach it.

create table public.verificaciones (
  clave text primary key,
  estado text not null check (estado in ('verified', 'partial', 'false')),
  datos jsonb not null,
  actualizado timestamptz not null default now()
);

alter table public.verificaciones enable row level security;
