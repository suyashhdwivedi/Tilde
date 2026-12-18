const account=$('account');
const project=/* PROJECT */;
const desktop=location.origin==='https://tilde.invalid' && !!window.chrome?.webview;
const sessionKey='tilde.auth.'+project.url.split('.')[0].slice(8);
const client=project.url ? TildeSDK.createClient(project.url,project.publishableKey,{
  auth:{flowType:'pkce',storageKey:sessionKey,detectSessionInUrl:false}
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
const profileKey=name=>owner && name==='bests'?'tilde.bests.'+owner:'typeflow.v1.'+name;
let syncTask, syncTimer, repeatSync=false, authBusy=false;
const message=s=>text('account-message',s);
function syncStatus(s){
  text('sync-status',s);
  text('storage-note',s);
}
function scheduleSync(){
  if(!owner)return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(syncLessons,300);
}
function syncLessons(){
  if(!owner||!client)return;
  if(syncTask){repeatSync=true;return syncTask}
  syncStatus('Syncing lessons…');
  $('sync-now').disabled=true;
  syncTask=transferLessons().catch(()=>{
    syncStatus('Sync paused. Your local lessons will retry when you reconnect or choose Sync now.');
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
async function transferLessons(){
  if(!navigator.onLine || storedOwner()!==owner)throw Error();
  const session=checked(await client.auth.getSession()).session;
  if(session?.user.id!==owner)throw Error();
  const table=()=>client.from('tilde_lessons');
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
    for(const row of page){
      remote.add(row.id);
      if(!existing.has(row.id))missing.push(row.id);
    }
    after=page.at(-1).id;
    if(page.length<500)break;
  }
  const bests=storage.read('bests');
  let changed=false;
  for(let i=0;i<missing.length;i+=30){
    const rows=checked(await table().select('id,summary,details').eq('owner',owner).in('id',missing.slice(i,i+30)));
    for(const {id,summary,details} of rows){
      if(!validSummary(summary)||!validDetail(details)||summary.id!==id||details.id!==id||
        !Array.isArray(details.books)||!details.passages.every(p=>/^[a-zA-Z .,']+$/.test(p)))throw Error();
      await persistLesson({summary,details},true);
      const key=['words','time'].includes(summary.mode)?summary.mode+'-'+summary.length:summary.mode;
      if(summary.mode!=='zen'||summary.ms>=zenMinimum)bests[key]=Math.max(bests[key]||0,summary.wpm);
      changed=true;
    }
  }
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
    if(remote.has(summary.id))continue;
    const details=await loadRecords(db,'details',summary.id);
    if(!validDetail(details)||!uuid(summary.id)||storedOwner()!==owner)throw Error();
    const {error}=await table().insert({owner,id:summary.id,summary,details});
    if(error && error.code!=='23505')throw error;
  }
  if(unsaved.size)throw Error();
  syncStatus('Synced · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));
}
function viewAccount(){
  text('account-title',owner?'Your account':'Sign in');
  text('account-sub',owner?'New lessons sync across your signed-in devices. A local copy stays on this device.':
    'Sync new lessons between Windows and the web. Guest history stays on this device.');
  if(state?.phase==='paused') $('account-sub').textContent+=' Switching accounts ends your paused test.';
  $('account-user').hidden=!owner;
  $('guest').hidden=$('google').hidden=!!owner;
  $('google').disabled=!client;
  message(client?'':'Accounts are not configured in this build. You can still practice as a guest.');
}
async function perform(action){
  if(authBusy||!client)return;
  authBusy=true;
  message('Please wait…');
  $('google').disabled=$('logout').disabled=true;
  try{await action()}
  catch{
    message('Could not complete this request. Check your connection and try again.');
  }finally{
    authBusy=false;
    $('google').disabled=$('logout').disabled=false;
    if(storedOwner()!==owner)location.reload();
  }
}
const callback='http://127.0.0.1:47853/tilde/';
async function googleSignIn(){
  if(!desktop && !['https:','http:'].includes(location.protocol)){
    message('Use the live website or Windows app for Google sign-in.');return;
  }
  const result=checked(await client.auth.signInWithOAuth({provider:'google',options:{
    redirectTo:desktop?callback:location.origin+'/',skipBrowserRedirect:true
  }}));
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
  $('sign-in').onclick=$('settings-account').onclick=open;
  $('guest').onclick=$('account-close').onclick=()=>{if(!authBusy)account.close()};
  account.onclose=()=>{
    if(desktop)window.chrome.webview.postMessage('cancel-google');
  };
  account.oncancel=e=>{if(authBusy)e.preventDefault()};
  $('google').onclick=()=>perform(googleSignIn);
  $('sync-now').onclick=syncLessons;
  $('logout').onclick=()=>perform(async()=>{
    checked(await client.auth.signOut({scope:'local'}));
  });
  if(!client)return;
  if(owner){
    text('sign-in','Account');
    text('settings-account','Account & sync');
    syncStatus('Checking for new lessons…');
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
    if(!code){message('Google sign-in did not complete. Please try again.');return}
    perform(async()=>{checked(await client.auth.exchangeCodeForSession(code))});
  }
  if(desktop){
    window.chrome.webview.addEventListener('message',event=>{
      if(typeof event.data==='string' && event.data.startsWith('oauth:'))finishGoogle(event.data.slice(6));
    });
  }else{
    const query=new URLSearchParams(location.search);
    if(query.has('code')||query.has('error')){
      history.replaceState(null,'',location.pathname);
      finishGoogle(query.get('code'));
    }
  }
}
