-- OAuth 2.1 for the MCP server, so an AI assistant connects with a sign-in instead of a pasted key.
-- The assistant registers itself (oauth_clients, RFC 7591), sends the recruiter to /oauth/authorize,
-- and trades the one-time code (oauth_codes, with PKCE) for an access token, which is an mcp_keys key
-- named after the assistant: it shows up in "Connect AI" and can be revoked there.
-- Only the server touches these tables (service role): RLS on, no policies.
create table public.oauth_clients (
  id text primary key,
  nombre text not null,
  redirect_uris text[] not null,
  creado timestamptz not null default now()
);

create table public.oauth_codes (
  hash text primary key,
  client_id text not null references public.oauth_clients (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  redirect_uri text not null,
  challenge text not null,
  caduca timestamptz not null,
  usado boolean not null default false
);

alter table public.oauth_clients enable row level security;
alter table public.oauth_codes enable row level security;
