// Run against disposable in-memory Postgres only, after auth-test.cjs.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const fixture=require('./outputs/fixture.json');
(async()=>{
 const db=new PGlite();
 const b='bbbbbbbb-bbbb-4bbb-abbb-123456789123';
 const run=file=>db.exec(fs.readFileSync(file,'utf8'));
 const insert=async (s=fixture.summary,d=fixture.details,owner=fixture.owner)=>db.query(
  'insert into public.tilde_lessons(owner,id,summary,details) values ($1,$2,$3,$4)',[owner,s.id,s,d]);
 const count=async()=>Number((await db.query('select count(*) from public.tilde_lessons')).rows[0].count);
 try {
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${fixture.owner}'),('${b}');
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.claims')::jsonb$$;
 grant usage on schema auth to authenticated;`);
 for (const f of ['setup.sql','migrations/001_payload.sql','migrations/002_quota.sql'])await run(f);
 await insert({...fixture.summary,letters:null},fixture.details,b);
 await db.exec('begin');await run('migrations/003_validate.sql');await db.exec('commit');
 assert.equal(await count(),1);
 await db.exec('set role anon');await assert.rejects(count,{code:'42501'});
 await db.exec(`set role authenticated;set test.uid='${fixture.owner}';set test.claims='{}'`);
 assert.equal(await count(),0);
 await assert.rejects(insert(fixture.summary,fixture.details,b),{code:'42501'});
 for(const s of [{letters:null},{date:null},{wpm:'1'},{accuracy:101},{letters:{a:[1,2]}},{extra:42},{length:1}]){
   await assert.rejects(insert({...fixture.summary,...s}),{code:'23514'});
 }
 for(const d of [{reached:0},{books:[]},{samples:[[0,0],[1,null]]},{passages:[null],books:['']}]){
   await assert.rejects(insert(undefined,{...fixture.details,...d}),{code:'23514'});
 }
 for(const [mode,length] of [['time',15],['words',25],['quote',0],['focus',0],['zen',0]]){
   const id=crypto.randomUUID();
   await insert({...fixture.summary,id,mode,length},{...fixture.details,id});
 }
 assert.equal(await count(),5);
 await db.exec(`set test.claims='{"is_anonymous":true}'`);
 assert.equal(await count(),0);
 await assert.rejects(insert(),{code:'42501'});
 await db.exec(`set test.claims='{}';set test.uid='${b}'`);
 assert.equal(await count(),1);
 const a=fixture.owner,sid1=crypto.randomUUID(),sid2=crypto.randomUUID(),sidB=crypto.randomUUID();
 await db.exec("reset role;create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now(),not_after timestamptz)");
 for(const [sid,id] of [[sid1,a],[sid2,a],[sidB,b]])await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[sid,id]);
 await run('migrations/004_privacy.sql');
 const as=async(uid,sid)=>db.exec("set role authenticated;set test.uid='"+uid+"'; set test.claims='"+JSON.stringify({session_id:sid})+"'");
 const rpc=async(action,epoch=null,uid=a)=>(await db.query('select public.tilde_privacy($1,$2,$3) result',[action,uid,epoch])).rows[0].result;
 const add=async(epoch)=>{
   const id=crypto.randomUUID();
   return db.query("insert into public.tilde_lessons(owner,id,summary,details,sync_epoch) values ($1,$2,$3,$4,$5)",[a,id,{...fixture.summary,id},{...fixture.details,id},epoch]);
 };
 const denied=fn=>assert.rejects(fn(),{code:'42501'});
 await db.exec('set role anon');await denied(()=>rpc('status'));
 await as(a,sid1);assert.equal(await count(),5);
 await denied(()=>rpc('clear-history',0,b));await denied(()=>rpc('delete-account',0,b));
 await denied(()=>add(0));assert.equal((await rpc('enable-adult-2.0.2',0)).enabled,true);
 await add(0);await denied(()=>insert());
 await as(a,sid2);await denied(()=>add(0));
 await rpc('enable-adult-2.0.2',0);await add(0);
 await rpc('pause');await denied(()=>add(0));
 await rpc('enable-adult-2.0.2',0);
 await as(a,sid1);assert.equal((await rpc('clear-history',0)).epoch,1);assert.equal(await count(),0);
 await as(a,sid2);await denied(()=>add(0));await denied(()=>add(1));await denied(()=>rpc('enable-adult-2.0.2',0));
 await rpc('enable-adult-2.0.2',1);await denied(()=>add(0));await add(1);
 await db.exec("reset role;update auth.sessions set created_at=now()-interval '15 minutes' where id='"+sid2+"'");
 await as(a,sid2);await assert.rejects(rpc('delete-account',1),{code:'PT403'});
 await as(a,sid1);assert.equal((await rpc('delete-account',1)).deleted,true);
 await as(a,sid2);assert.equal(await count(),0);await denied(()=>add(1));await denied(()=>rpc('status'));
 await as(b,sidB);assert.equal(await count(),1);
 await db.exec('reset role');assert.equal(await count(),1);
 for(const table of ['history','choices','counters'])assert.equal((await db.query('select count(*) n from tilde_quota.'+table+' where owner=$1',[a])).rows[0].n,0);
 console.log('PASS session choices, rejection of legacy inserts and offline replay, reauthentication, deletion and cascades');
 console.log('PASS migration, existing data, owner isolation, guest restrictions, 11 malformed records and 5 modes');
 }finally{await db.close()}
})().catch(e=>{console.error(e.message,e.code,e.where);process.exitCode=1});
