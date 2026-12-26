const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('node:assert/strict');
const remote=[], errors=[];
let exchanges=0;
const user={id:'1aaaaaaa-aaaa-4aaa-aaaa-123456789012',email:'demo@example.test',aud:'authenticated',app_metadata:{},user_metadata:{}};
const token={access_token:'example-token',refresh_token:'example-refresh',expires_in:3600,token_type:'bearer',user};
const config={url:'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',publishableKey:'sb_publishable_test'};
async function page(browser,native=false,guest=false){
 const p=await browser.newPage({viewport:{width:1050,height:760},reducedMotion:'reduce'});p.setDefaultTimeout(11000);
 const origin=native?'https://tilde.invalid':'https://typetilde.pages.dev';
 const html=fs.readFileSync(native?'src/desktop/desktop.html':'outputs/Tilde.html','utf8').replace(/const project=\{[^}]*\};/,'const project='+JSON.stringify(guest?{url:'',publishableKey:''}:config)+';');
 const policy=require('./src/policy.cjs')(html,config.url);
 if(native)await p.addInitScript(()=>{window.chrome.webview={postMessage:v=>{if(v.startsWith('google:'))window.oauth=v.slice(7)},addEventListener:(k,f)=>window.reply=f}});
 p.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('net::ERR_FAILED'))errors.push(msg.text().slice(0,180))});
 p.on('pageerror',e=>{errors.push(e);console.log(e.message)});
 await p.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  if(u.origin===origin)return route.fulfill({contentType:'text/html',body:html,headers:{'Content-Security-Policy':policy}});
  if(u.origin!==config.url)return route.abort();
  const ok=json=>route.fulfill({json});

  if(path.endsWith('authorize')){
    assert.equal(u.searchParams.get('code_challenge_method').toLowerCase(),'s256');
    return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(origin+'/?code=00000000-0000-4000-b000-000000000001')+')</script>'});
  }
  if(path.endsWith('token')){exchanges++;return ok(token)}
  if(path.endsWith('user'))return ok(user);
  if(path.endsWith('logout'))return ok({});
  if(path.endsWith('tilde_lessons')){
    if(req.method()==='POST'){const record=req.postDataJSON();assert.equal(record.owner,user.id);fs.writeFileSync('outputs/fixture.json',JSON.stringify(record));remote.push(record);return ok({})}
    assert.equal(u.searchParams.get('owner'),'eq.'+user.id);
    return ok(u.searchParams.get('select')==='id'?remote.map(({id})=>({id})):remote);
  }
  return route.abort();
 });
 await p.goto(origin);return p;
}
const sign=async p=>{
 await p.click('#sign-in');await p.click('#google');
 await p.waitForSelector('#sign-in:text("Account")');await p.waitForFunction(()=>document.querySelector('#sync-status').textContent.startsWith('Synced'));
};
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 // Check the actual Windows content security policy before running the mocks.
 {
   const file='src/desktop/desktop.html',origin='https://tilde.invalid/';
   const tab=await b.newPage();
   const policy=fs.readFileSync('src/desktop/Policy.txt','utf8');
   assert.ok(policy.includes("default-src 'none'")&&!policy.includes('unsafe-'));
   tab.on('console',m=>{if(/content security policy/i.test(m.text()))errors.push(m.text().slice(0,150))});
   tab.on('pageerror',e=>errors.push(e));
   await tab.route('**/*',route=>route.request().url()===origin?
      route.fulfill({contentType:'text/html',body:fs.readFileSync(file),headers:{'Content-Security-Policy':policy}}):route.abort());
   await tab.goto(origin);
   await tab.click('#start-practice',{timeout:3500});
   await tab.close();
 }
 assert.deepEqual(errors,[]);
 const guest=await page(b,false,true);await guest.click('#sign-in');assert.ok(await guest.isDisabled('#google'));await guest.click('#guest');await guest.click('#start-practice');await guest.close();
 const unsolicited=await page(b);
 await unsolicited.goto('https://typetilde.pages.dev/?code=00000000-0000-4000-b000-000000000001');
 await unsolicited.waitForSelector('#account-message:text("did not complete")');
 assert.equal(exchanges,0);assert.equal(new URL(unsolicited.url()).search,'');await unsolicited.close();
 const p=await page(b);
 await p.click('#sign-in');assert.equal(await p.locator('#account input,#account form').count(),0);await p.screenshot({path:'outputs/account.png'});
 await p.click('#account-close');await sign(p);
 await p.click('#start-practice');await p.click('#zen');await p.keyboard.type('try');await p.keyboard.press('Enter');
 await p.waitForSelector('#results');for(let i=0;!remote.length && i<70;i++)await p.waitForTimeout(100);assert.equal(remote.length,1);
 await p.click('#settings-open');await p.click('#settings-account');await p.click('#logout');await p.waitForSelector('#sign-in:text("Sign in")');
 await p.click('#start-practice');await p.click('#history-open');await p.waitForSelector('#log-empty');
 assert.equal(remote.length,1);
 const original=remote[0];
 assert.ok(original.details.passages.length);
 const fake='22222222-2222-4222-8222-111111111111';
 remote.push({id:fake,summary:{...original.summary,id:fake},details:{...original.details,id:fake,reached:-1}});
 remote.sort((a,b)=>a.id.localeCompare(b.id));
 const win=await page(b,true);
 await win.click('#sign-in');await win.click('#google');await win.waitForFunction(()=>window.oauth);
 const url=new URL(await win.evaluate(()=>window.oauth));assert.equal(url.searchParams.size,4);assert.equal(url.searchParams.get('redirect_to'),'http://127.0.0.1:47853/tilde/');console.log(url.pathname,url.searchParams.get('code_challenge_method'));
 await win.evaluate(()=>window.reply({data:'oauth:00000000-0000-4000-b000-000000000001'}));
 await win.waitForSelector('#sign-in:text("Account")');await win.waitForFunction(()=>document.querySelector('#sync-status').textContent.includes('1 unsupported'));
 await win.click('#start-practice');await win.click('#history-open');await win.waitForSelector('#log-data');assert.equal(await win.textContent('#lesson-total'),'1');await win.click('#lesson-items button');await win.waitForSelector('#practice-again');
 const web=await page(b);await web.click('#sign-in');await web.click('#google');await web.waitForSelector('#sign-in:text("Account")');
 assert.equal(await win.locator('#account input,#account form').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS simulated Google OAuth, browser and Windows bundle, logout, guest separation and synced replay');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
