-- Run once in the SQL editor of a dedicated Tilde project.
begin;
create table if not exists public.tilde_lessons (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  summary jsonb not null,
  details jsonb not null,
  created_at timestamptz not null default now(),
  primary key (owner,id),
  check (jsonb_typeof(summary)='object' and summary ? 'id' and summary->>'id'=id::text),
  check (jsonb_typeof(details)='object' and details ? 'id' and details->>'id'=id::text)
);
alter table public.tilde_lessons enable row level security;
revoke all on public.tilde_lessons from anon, authenticated, public;
grant select on public.tilde_lessons to authenticated;
grant insert (owner,id,summary,details) on public.tilde_lessons to authenticated;
drop policy if exists read_own on public.tilde_lessons;
drop policy if exists add_own on public.tilde_lessons;
create policy read_own on public.tilde_lessons for select to authenticated using ((select auth.uid()) = owner);
create policy add_own on public.tilde_lessons for insert to authenticated with check ((select auth.uid()) = owner);
commit;
