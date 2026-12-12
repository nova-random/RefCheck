-- Phone numbers of referees we may call (src/lib/telefonos.ts, src/lib/llamada.ts). Only numbers in this table
-- are ever called, so it doubles as the allow-list. Kept out of git: they are real people's numbers.
-- Only the server reads and writes it, with the service role key: RLS is on with no policies.

create table public.telefonos_contacto (
  persona_id text primary key,
  nombre text not null,
  telefono text not null check (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  actualizado timestamptz not null default now()
);

alter table public.telefonos_contacto enable row level security;
