-- v2.0.2. Apply after 003 in the dedicated Tilde project, with both clients ready.
-- Old clients keep their local data but can no longer upload without explicit enrolment.
begin;
set local lock_timeout = '3s';
create table tilde_quota.history (
 owner uuid primary key references auth.users(id) on delete cascade,
 generation integer not null default 0 check(generation>=0)
);
create table tilde_quota.choices (
 owner uuid not null references auth.users(id) on delete cascade,
 sid uuid not null references auth.sessions(id) on delete cascade,
 notice text not null, enabled_at timestamptz not null, paused_at timestamptz,
 primary key(owner,sid)
);
revoke all on tilde_quota.history,tilde_quota.choices from public,anon,authenticated;
alter table tilde_quota.history enable row level security;
alter table tilde_quota.choices enable row level security;
alter table public.tilde_lessons add column sync_epoch integer;
grant insert(sync_epoch) on public.tilde_lessons to authenticated;

create function tilde_quota.active_session() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists(
 select 1 from auth.sessions s where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function tilde_quota.active_session() from public,anon;
grant execute on function tilde_quota.active_session() to authenticated;
create policy tilde_live_session on public.tilde_lessons as restrictive for all to authenticated
using ((select tilde_quota.active_session())) with check ((select tilde_quota.active_session()));

create function tilde_quota.validate_generation() returns trigger
language plpgsql security definer set search_path='' as $$
declare g integer;
begin
 if new.owner is distinct from auth.uid() or not tilde_quota.active_session() then
  raise exception 'Session required' using errcode='42501';
 end if;
 select generation into g from tilde_quota.history where owner=new.owner for update;
 if g is null or new.sync_epoch is distinct from g or not exists(
  select 1 from tilde_quota.choices where owner=new.owner and sid=(auth.jwt()->>'session_id')::uuid
  and paused_at is null and notice='2.0.2') then
  raise exception 'Enable sync in the updated app' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function tilde_quota.validate_generation() from public,anon,authenticated;
create trigger tilde_generation before insert on public.tilde_lessons
for each row execute function tilde_quota.validate_generation();

create function public.tilde_privacy(action text, expected_owner uuid, expected_epoch integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s uuid:=(auth.jwt()->>'session_id')::uuid; g integer; choice tilde_quota.choices;
begin
 if u is null or expected_owner is distinct from u or not tilde_quota.active_session() then
  raise exception 'Session required' using errcode='42501';
 end if;
 insert into tilde_quota.history(owner) values(u) on conflict do nothing;
 select generation into strict g from tilde_quota.history where owner=u for update;
 if action='enable-adult-2.0.2' then
  if expected_epoch is distinct from g then raise exception 'History changed' using errcode='42501';end if;
  insert into tilde_quota.choices values(u,s,'2.0.2',clock_timestamp(),null)
  on conflict(owner,sid) do update set enabled_at=excluded.enabled_at,notice=excluded.notice,paused_at=null;
 elsif action='pause' then
  update tilde_quota.choices set paused_at=clock_timestamp() where owner=u and sid=s and paused_at is null;
 elsif action in ('clear-history','delete-account') then
  if not exists(select 1 from auth.sessions where user_id=u and id=s and created_at>=now()-interval '10 minutes') then
   raise exception 'Sign out and sign in again' using errcode='PT403';
  end if;
  if expected_epoch is distinct from g then raise exception 'History changed' using errcode='42501';end if;
  if action='delete-account' then
   -- Dedicated project only. Existing user FKs cascade to lessons and session records.
   delete from auth.users where id=u;
   if not found then raise exception 'Account unavailable';end if;
   return jsonb_build_object('deleted',true);
  end if;
  update tilde_quota.history set generation=g+1 where owner=u returning generation into g;
  update tilde_quota.choices set paused_at=clock_timestamp() where owner=u and paused_at is null;
  delete from public.tilde_lessons where owner=u;
 elsif action is distinct from 'status' then raise exception 'Unknown choice' using errcode='22023';
 end if;
 select * into choice from tilde_quota.choices where owner=u and sid=s;
 return jsonb_build_object('epoch',g,'enabled',coalesce(choice.notice='2.0.2' and choice.paused_at is null,false),
 'notice',choice.notice,'enabled_at',choice.enabled_at,'paused_at',choice.paused_at);
end $$;
revoke all on function public.tilde_privacy(text,uuid,integer) from public,anon;
grant execute on function public.tilde_privacy(text,uuid,integer) to authenticated;
commit;
