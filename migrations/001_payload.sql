-- Tilde v2.0. Run once. Existing rows and ownership rules stay unchanged.
begin;
set local lock_timeout = '3s';
alter table public.tilde_lessons
  add constraint tilde_lesson_payload_v1 check (
    (octet_length(summary::text)::bigint + octet_length(details::text) <= 1048576
     and summary->>'id' = id::text
     and details->>'id' = id::text
     and summary->>'mode' in ('time','words','quote','zen','focus')
     and jsonb_typeof(summary->'mode') = 'string'
     and jsonb_typeof(details->'passages') = 'array'
     and jsonb_typeof(details->'samples') = 'array'
     and details->'passages'->0 is not null
     and details->'samples'->1 is not null
    ) is true
  ) not valid;
commit;
