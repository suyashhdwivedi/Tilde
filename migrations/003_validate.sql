-- Run once after 001 and 002, in one transaction. Existing records stay intact.
set local lock_timeout = '3s';
create schema tilde_validation;
revoke all on schema tilde_validation from public, anon, authenticated;

create function tilde_validation.valid_lesson(s jsonb, d jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  k text;
  v jsonb;
  n numeric;
  count_lines integer;
begin
  if (jsonb_typeof(s)='object' and jsonb_typeof(d)='object'
      and octet_length(s::text)::bigint + octet_length(d::text) <= 1048576
      and jsonb_typeof(s->'id')='string' and s->'id'=d->'id'
      and s - array['id','date','mode','length','ms','wpm','raw','accuracy','errors','hits','correct','skipped','words','letters']='{}'::jsonb
      and d - array['id','books','passages','reached','samples']='{}'::jsonb
      and case s->>'mode'
        when 'time' then s->'length' in ('15','30','60','120')
        when 'words' then s->'length' in ('10','25','50','100')
        else s->>'mode' in ('zen','quote','focus') and s->'length'='0'::jsonb end
      and jsonb_typeof(s->'ms')='number' and (s->>'ms')::numeric between 0 and 31536000000
      and jsonb_typeof(s->'letters')='object'
      and jsonb_typeof(d->'passages')='array' and jsonb_typeof(d->'books')='array'
      and jsonb_typeof(d->'samples')='array' and jsonb_array_length(d->'samples') between 2 and 512
      and jsonb_typeof(d->'reached')='number') is not true then return false; end if;
  foreach k in array array['date','wpm','raw','accuracy','errors','hits','correct','skipped','words'] loop
    n := (s->>k)::numeric;
    if (jsonb_typeof(s->k)='number' and n=trunc(n) and n between 0 and
        case k when 'date' then 8639999999999999 when 'accuracy' then 100 else 1000000000 end)
        is not true then return false; end if;
  end loop;
  for k,v in select * from jsonb_each(s->'letters') loop
    if (k collate "C" ~ '^[a-z]$' and jsonb_array_length(v)=2
        and jsonb_typeof(v->0)='number' and jsonb_typeof(v->1)='number'
        and (v->>0)::numeric between 0 and 1000000000
        and (v->>1)::numeric between 0 and (v->>0)::numeric
        and (v->>0)::numeric=trunc((v->>0)::numeric)
        and (v->>1)::numeric=trunc((v->>1)::numeric)) is not true then return false; end if;
  end loop;
  count_lines := jsonb_array_length(d->'passages');
  n := (d->>'reached')::numeric;
  if count_lines not between 1 and 4096 or count_lines<>jsonb_array_length(d->'books')
      or n<>trunc(n) or n not between 1 and count_lines then return false; end if;
  for v in select value from jsonb_array_elements(d->'passages') loop
    if (jsonb_typeof(v)='string' and length(v#>>'{}') between 1 and 40000
        and btrim(v#>>'{}')<>'' and (v#>>'{}') collate "C" ~ '^[a-zA-Z .,'']+$') is not true then return false; end if;
  end loop;
  for v in select value from jsonb_array_elements(d->'books') loop
    if (jsonb_typeof(v)='string' and length(v#>>'{}')<=256
        and (v#>>'{}') collate "C" ~ '^[a-z0-9_/-]*$') is not true then return false; end if;
  end loop;
  for v in select value from jsonb_array_elements(d->'samples') loop
    if (jsonb_array_length(v)=2 and jsonb_typeof(v->0)='number' and jsonb_typeof(v->1)='number'
        and (v->>0)::numeric between 0 and 31536000000
        and (v->>1)::numeric between 0 and 1000000000) is not true then return false; end if;
  end loop;
  return (d->'samples'->-1->>0)::numeric > 0;
exception when data_exception then return false;
end;
$$;
revoke all on function tilde_validation.valid_lesson(jsonb,jsonb) from public, anon;
grant execute on function tilde_validation.valid_lesson(jsonb,jsonb) to authenticated;
alter table public.tilde_lessons add constraint tilde_lesson_payload_v2
  check (tilde_validation.valid_lesson(summary,details) is true) not valid;
create policy signed_in_owner on public.tilde_lessons as restrictive for all to authenticated
  using ((select auth.uid()) = owner and ((select auth.jwt())->>'is_anonymous') is distinct from 'true')
  with check ((select auth.uid()) = owner and ((select auth.jwt())->>'is_anonymous') is distinct from 'true');
