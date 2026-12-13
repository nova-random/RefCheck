-- Postings already read from a platform, reused when the same account is asked for again
-- (src/lib/cache-importaciones.ts). Key: platform | account as typed (normalised). `datos` is the
-- platform's result with its postings. Only the server reads and writes it, with the service role key:
-- RLS is on with no policies, so no user token can reach it.

create table public.importaciones (
  clave text primary key,
  datos jsonb not null,
  actualizado timestamptz not null default now()
);

alter table public.importaciones enable row level security;
