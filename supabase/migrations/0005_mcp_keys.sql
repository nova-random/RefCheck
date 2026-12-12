-- Personal keys for the Fast check MCP server (/api/mcp). A recruiter creates one in "Connect AI"
-- (/connect) and pastes it into their MCP client (any AI assistant that supports MCP). Only a SHA-256 hash is stored; the key itself is shown once.
-- The server looks the hash up with the service role and then works with a session of that same user,
-- so RLS keeps each company's rows apart exactly as in the web app.
create table public.mcp_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null default 'Claude',
  hash text not null unique,
  prefijo text not null,
  creada timestamptz not null default now(),
  usada timestamptz
);

create index mcp_keys_user on public.mcp_keys (user_id);

alter table public.mcp_keys enable row level security;

-- Each person sees, creates and revokes only their own keys. The hash never leaves the server's view
-- in practice (the app only selects id, nombre, prefijo and dates), but it is useless without the key.
create policy "own keys: read" on public.mcp_keys for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own keys: create" on public.mcp_keys for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own keys: revoke" on public.mcp_keys for delete to authenticated
  using (user_id = (select auth.uid()));
