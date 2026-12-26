-- Run once from the Supabase SQL editor. Only counts future inserts.
begin;
set local lock_timeout = '3s';
create schema tilde_quota;
revoke all on schema tilde_quota from public, anon, authenticated;
create table tilde_quota.counters (
  owner uuid primary key references auth.users(id) on delete cascade,
  minute_start bigint not null, lessons integer not null,
  hour_start bigint not null, payload_bytes bigint not null
);
revoke all on tilde_quota.counters from public, anon, authenticated;
alter table tilde_quota.counters enable row level security;

create function tilde_quota.count_lesson() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t bigint := floor(extract(epoch from clock_timestamp()))::bigint;
  n integer;
  bytes_used bigint;
begin
  insert into tilde_quota.counters as c
    (owner, minute_start, lessons, hour_start, payload_bytes)
  values (new.owner, t/60, 1, t/3600,
          octet_length(new.summary::text)::bigint + octet_length(new.details::text))
  on conflict (owner) do update set
    minute_start = greatest(c.minute_start, excluded.minute_start),
    lessons = case when c.minute_start < excluded.minute_start then 1 else c.lessons + 1 end,
    hour_start = greatest(c.hour_start, excluded.hour_start),
    payload_bytes = excluded.payload_bytes +
      case when c.hour_start < excluded.hour_start then 0 else c.payload_bytes end
  returning lessons, payload_bytes into n, bytes_used;
  if n > 120 or bytes_used > 8388608 then
    raise exception 'Lesson sync limit reached. Retry after the current minute or hour.' using errcode='PT429';
  end if;
  return new;
end;
$$;
revoke all on function tilde_quota.count_lesson() from public, anon, authenticated;
create trigger tilde_count_lesson after insert on public.tilde_lessons
for each row execute function tilde_quota.count_lesson();
commit;
