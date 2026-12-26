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
 console.log('PASS migration, existing data, owner isolation, guest restrictions, 11 malformed records and 5 modes');
 }finally{await db.close()}
})().catch(e=>{console.error(e.message,e.code,e.where);process.exitCode=1});
