-- A candidate's own checked CV (/me/verify): what the CV claims and the result of the check, one row per
-- candidate account. The work-life report itself is never stored, only how each CV line compared with it.
-- Each candidate reads and writes only their own row. Applying to a job copies the CV into the recruiter's
-- position; that is done by the server with the service role (src/lib/candidate-cv.ts).
create table public.candidate_cvs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null,
  claims jsonb not null,
  revision jsonb not null,
  vida_laboral boolean not null default false,
  -- Jobs applied to, as "company_id:position_id".
  aplicadas text[] not null default '{}',
  actualizado timestamptz not null default now()
);

alter table public.candidate_cvs enable row level security;

create policy "own cv: read" on public.candidate_cvs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own cv: create" on public.candidate_cvs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own cv: update" on public.candidate_cvs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own cv: delete" on public.candidate_cvs for delete to authenticated
  using (user_id = (select auth.uid()));
