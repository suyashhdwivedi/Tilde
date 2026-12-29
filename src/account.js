const account=$('account');
const project=/* PROJECT */;
const desktop=location.origin==='https://tilde.invalid' && !!window.chrome?.webview;
const sessionKey='tilde.auth.'+project.url.split('.')[0].slice(8);
const siteOrigin='https://typetilde.pages.dev';
const loginOrigin=desktop || location.origin===siteOrigin;
const client=project.url && loginOrigin ? TildeSDK.createClient(project.url,project.publishableKey,{
  auth:{flowType:'pkce',storageKey:sessionKey,detectSessionInUrl:false,autoRefreshToken:true,persistSession:true}
}) : null;
const uuid=value=>typeof value==='string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
function storedOwner(){
  try {
    const id=client && JSON.parse(localStorage.getItem(sessionKey))?.user?.id;
    return uuid(id)?id:null;
  } catch {return null}
}
// Keep guest storage compatible with 1.x and 2.0. Change profiles on a full
// reload so no memory cache, pending journal or test crosses account boundaries.
const owner=storedOwner();
const profileKey=name=>owner ? 'tilde.'+name+'.'+owner : 'typeflow.v1.'+name;
const preferenceKey='tilde.save.'+(owner||'guest'), syncKey='tilde.sync.'+owner;
const queuePrefix=syncKey+'.pending.';
function getChoice(key){try{return localStorage.getItem(key)}catch{return null}}
function rememberPractice(){return getChoice(preferenceKey)==='2.0.2'}
function syncChoice(){
  if(!owner||!rememberPractice()||storedOwner()!==owner||getChoice(syncKey+'.pause'))return null;
  const value=getChoice(syncKey);
  return value && /^\d+:[a-f0-9-]{36}$/.test(value)?value:null;
}
function queueNewLesson(id){
  const choice=syncChoice();
  if(choice)try{localStorage.setItem(queuePrefix+id,choice)}catch{syncStatus('Lesson saved locally. Upload queue is full.')}
}
function removeKeys(prefix){
  for(const key of Object.keys(localStorage))if(key.startsWith(prefix))localStorage.removeItem(key);
}
function pauseLocal(){
  if(!owner)return;
  clearTimeout(syncTimer);repeatSync=false;
  localStorage.removeItem(syncKey);removeKeys(queuePrefix);
  syncStatus('Sync off · queued uploads cancelled');
  updateChoices();
}
async function privacy(action='status',expected_epoch=null){
  stillOwner();
  const result=checked(await client.rpc('tilde_privacy',{action,expected_owner:owner,expected_epoch}));
  stillOwner();
  if(action==='delete-account'?result?.deleted!==true:!Number.isSafeInteger(result?.epoch))throw Error('Unexpected response');
  return result;
}
let syncTask, syncTimer, repeatSync=false, authBusy=false;
const message=s=>text('account-message',s);
function syncStatus(s){
  text('sync-status',s);
  text('storage-note',s);
}
function stillOwner(){
  if(!owner || storedOwner()!==owner)throw Error('Account changed');
}
function syncable(id,summary,details){
  if(!uuid(id)||!validSummary(summary)||!validDetail(details)||summary.id!==id||details.id!==id)return false;
  if(Object.keys(summary).length!==14 || Object.keys(details).length!==5)return false;
  if(!['time','words'].includes(summary.mode)&&summary.length!==0)return false;
  if(!Number.isSafeInteger(summary.date)||summary.ms>31536000000)return false;
  for(const key of ['wpm','raw','errors','hits','correct','skipped','words','accuracy']){
    if(!Number.isSafeInteger(summary[key])||summary[key]>1000000000)return false;
  }
  if(!summary.letters || typeof summary.letters!=='object'||Array.isArray(summary.letters))return false;
  if(!Object.entries(summary.letters).every(([k,v])=>/^[a-z]$/.test(k)&&Array.isArray(v)&&v.length===2&&
    v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000)&&v[1]<=v[0]))return false;
  if(details.passages.length>4096||details.samples.length>512||
    !Number.isSafeInteger(details.reached)||details.reached<1||details.reached>details.passages.length||
    !Array.isArray(details.books)||details.books.length!==details.passages.length||
    !details.books.every(book=>typeof book==='string'&&book.length<=256&&/^[a-z0-9_/-]*$/.test(book)))return false;
  if(!details.passages.every(line=>line.length<=40000&&/^[a-zA-Z .,']+$/.test(line)))return false;
  if(!details.samples.every(([ms,wpm])=>ms<=31536000000 && wpm<=1000000000))return false;
  return new TextEncoder().encode(JSON.stringify([summary,details])).length<=1048576;
}
let nextSync=0;
function scheduleSync(){
  if(document.hidden || !syncChoice())return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(syncLessons,Math.max(300,nextSync-Date.now()));
}
function syncLessons(){
  const ticket=syncChoice();
  if(document.hidden || !ticket||!client)return;
  if(syncTask){repeatSync=true;return syncTask}
  if(Date.now()<nextSync){scheduleSync();return}
  nextSync=Date.now()+5000;
  syncStatus('Syncing lessons…');
  $('sync-now').disabled=true;
  syncTask=transferLessons(ticket).catch(error=>{
    if(syncChoice()!==ticket)return;
    if(error?.code==='42501'){pauseLocal();return}
    if(error?.code==='PT429'||error?.status===429){
      nextSync=Date.now()+60000;
      syncStatus('Sync limit reached. Lessons are saved locally. Retrying in a minute.');
      scheduleSync();return;
    }
    syncStatus('Sync unavailable. Queued lessons retry on reconnect or Sync now.');
  }).finally(()=>{
    syncTask=null;
    $('sync-now').disabled=false;
    if(repeatSync){repeatSync=false;scheduleSync()}
  });
  return syncTask;
}
function checked({data,error}){
  if(error)throw error;
  return data;
}
async function transferLessons(ticket){
  const guard=()=>{stillOwner();if(ticket!==syncChoice())throw Error('Paused')};
  const epoch=Number(ticket.split(':')[0]);
  const status=await privacy();
  guard();
  if(!status.enabled || status.epoch!==epoch){
    pauseLocal();syncStatus('Cloud history or permissions changed. Sync is off.');return
  }
  if(!navigator.onLine || storedOwner()!==owner)throw Error();
  const session=checked(await client.auth.getSession()).session;
  if(session?.user.id!==owner)throw Error();
  const verified=checked(await client.auth.getUser()).user;
  if(verified?.id!==owner)throw Error('Sign in again');
  const table=()=>{guard();return client.from('tilde_lessons')};
  let skipped=0;
  const db=await database();
  const local=(await loadRecords(db,'lessons')).filter(validSummary);
  const existing=new Set(local.map(r=>r.id)), remote=new Set(), missing=[];
  let after;
  // Only fetch IDs on repeat syncs. Fetch full lesson content for missing IDs.
  for(;;){
    let q=table().select('id').eq('owner',owner).order('id').limit(500);
    if(after)q=q.gt('id',after);
    const page=checked(await q);
    if(!page.length)break;
    if(page.length>500 || page.some(({id},i)=>!uuid(id)||id<=(i?page[i-1].id:after||'')))throw Error('Invalid page');
    for(const row of page){
      remote.add(row.id);
      if(!existing.has(row.id))missing.push(row.id);
    }
    after=page.at(-1).id;
    if(page.length<500)break;
  }
  const bests=storage.read('bests');
  let changed=false;
  for(let i=0;i<missing.length;i+=8){
    const rows=checked(await table().select('id,summary,details').eq('owner',owner).in('id',missing.slice(i,i+8)));
    for(const {id,summary,details} of rows){
      guard();
      if(!remote.has(id)||!syncable(id,summary,details)){skipped++;continue}
      await persistLesson({summary,details},true);
      const key=['words','time'].includes(summary.mode)?summary.mode+'-'+summary.length:summary.mode;
      if(summary.mode!=='zen'||summary.ms>=zenMinimum)bests[key]=Math.max(bests[key]||0,summary.wpm);
      changed=true;
    }
  }
  guard();
  if(changed){
    const latest=storage.read('bests');
    for(const key of Object.keys(bests))latest[key]=Math.max(latest[key]||0,bests[key]);
    storage.save('bests',latest);
    if(practice.open&&!log.active){
      const rows=await allLessons();
      if(practice.open&&!log.active){log.all=rows;filterLessons()}
    }
  }
  for(const summary of local){
    guard();
    const key=queuePrefix+summary.id;
    if(getChoice(key)!==ticket)continue;
    if(remote.has(summary.id)){localStorage.removeItem(key);continue}
    const details=await loadRecords(db,'details',summary.id);
    if(!syncable(summary.id,summary,details)){skipped++;continue}
    const {error}=await table().insert({owner,id:summary.id,summary,details,sync_epoch:epoch});
    if(error?.code==='23514'){skipped++;continue}
    if(error && error.code!=='23505')throw error;
    guard();localStorage.removeItem(key);
  }
  guard();
  if(unsaved.size)throw Error();
  if(skipped){syncStatus('Sync finished with '+skipped+' unsupported lesson(s) skipped. No data was deleted.');return}
  syncStatus('Synced · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));
}
function viewAccount(){
  text('account-title',owner?'Your account':'Sign in');
  updateChoices();
  text('account-sub',owner?'Choose what stays here and what syncs. Your guest profile is separate.':
    'Under 18? Practice as a guest. Google shares your email and profile with Supabase for your Tilde account. Sign-in persists here. Cloud sync is optional and for adults only.');
  if(state?.phase==='paused') $('account-sub').textContent+=' Switching accounts ends your paused test.';
  $('account-user').hidden=!owner;
  $('guest').hidden=$('google').hidden=!!owner;
  $('google').disabled=!client;
  message(client?'':'Sign-in is available on typetilde.pages.dev and in the official Windows app. You can practice here as a guest.');
}
async function perform(action){
  if(authBusy)return;
  authBusy=true;
  message('Please wait…');
  $('google').disabled=$('logout').disabled=true;
  try{await action()}
  catch(error){
    message(error?.code==='PT403'?'Sign out and sign in again, then retry within 10 minutes.':'Could not confirm the result. Check your connection and account before retrying.');
  }finally{
    if($('account-message').textContent==='Please wait…')message('');
    authBusy=false;
    $('google').disabled=!client;$('logout').disabled=false;
    if(storedOwner()!==owner)location.reload();
  }
}
const callback='http://127.0.0.1:47853/tilde/';
async function googleSignIn(){
  if(!client || !loginOrigin || owner){
    message('Use the live website or Windows app for Google sign-in.');return;
  }
  const result=checked(await client.auth.signInWithOAuth({provider:'google',options:{
    redirectTo:desktop?callback:location.origin+'/',skipBrowserRedirect:true
  }}));
  const authURL=new URL(result.url);
  const params=authURL.searchParams;
  if(authURL.origin!==project.url || authURL.pathname!=='/auth/v1/authorize' ||
    params.get('provider')!=='google'||params.get('redirect_to')!==(desktop?callback:siteOrigin+'/')||
    params.get('code_challenge_method')?.toLowerCase()!=='s256'||
    !/^[a-zA-Z0-9_-]{43}$/.test(params.get('code_challenge')||''))throw Error('Invalid authorization request');
  sessionStorage.setItem(sessionKey+'.pending',String(Date.now()));
  if(desktop){
    window.chrome.webview.postMessage('google:'+result.url);
    message('Finish signing in through your browser, then return here.');
  }else location.assign(result.url);
}
function initAccount(){
  function open(){
    viewAccount();
    account.showModal();
  }
  initPrivacy();
  $('sign-in').onclick=$('settings-account').onclick=()=>{$('data-panel').open=false;open()};
  $('manage-data').onclick=()=>{
    $('data-panel').open=true;open();
    $('data-panel').querySelector('summary').focus();
  };
  $('guest').onclick=$('account-close').onclick=()=>{if(!authBusy)account.close()};
  account.onclose=()=>{
    if(desktop){window.chrome.webview.postMessage('cancel-google');try{sessionStorage.removeItem(sessionKey+'.pending')}catch{}}
  };
  account.oncancel=e=>{if(authBusy)e.preventDefault()};
  $('google').onclick=()=>perform(googleSignIn);
  $('sync-now').onclick=syncLessons;
  $('logout').onclick=()=>perform(async()=>{
    pauseLocal();
    if(navigator.onLine)try{await privacy('pause')}catch{}
    checked(await client.auth.signOut({scope:'local'}));
  });
  if(!client)return;
  const reloadIfChanged=()=>{if(!authBusy&&storedOwner()!==owner)location.reload()};
  window.addEventListener('storage',e=>{if(!e.key||e.key===sessionKey)reloadIfChanged()});
  window.addEventListener('pageshow',e=>{if(e.persisted)reloadIfChanged()});
  if(owner){
    text('sign-in','Account');
    text('settings-account','Account & data');
    syncStatus(syncChoice()?'Checking for new lessons…':'Sync off · no automatic uploads');
    document.addEventListener('visibilitychange',()=>document.hidden ? clearTimeout(syncTimer) : scheduleSync());
    window.addEventListener('online',scheduleSync);
    window.addEventListener('focus',scheduleSync);
  }
  client.auth.onAuthStateChange((event,session)=>{
    if(session?.user.id===owner && owner){
      text('identity',session.user.email||'Signed in');
      if(event==='INITIAL_SESSION'||event==='TOKEN_REFRESHED')scheduleSync();
    }
    setTimeout(()=>{if(!authBusy && storedOwner()!==owner)location.reload()},0);
  });
  function finishGoogle(code){
    if(!account.open)open();
    let elapsed=Infinity;
    try{
      elapsed=Date.now()-Number(sessionStorage.getItem(sessionKey+'.pending'));
      sessionStorage.removeItem(sessionKey+'.pending');
    }catch{}
    if(owner||elapsed<0||elapsed>600000||!code||!/^[A-Za-z0-9_-]{16,256}$/.test(code)){
      message('Google sign-in did not complete. Please try again from this window.');return
    }
    perform(async()=>{
      const result=checked(await client.auth.exchangeCodeForSession(code));
      if(uuid(result.user?.id))localStorage.removeItem('tilde.sync.'+result.user.id);
    });
  }
  if(desktop){
    window.chrome.webview.addEventListener('message',event=>{
      if(typeof event.data==='string' && event.data.startsWith('oauth:'))finishGoogle(event.data.slice(6));
    });
  }else{
    const query=new URLSearchParams(location.search);
    if(query.has('code')||query.has('error')){
      history.replaceState(null,'',location.pathname);
      finishGoogle(query.getAll('code').length===1&&!query.has('error')?query.get('code'):null);
    }
  }
}
