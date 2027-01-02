function updateChoices(){
  const saved=rememberPractice(), enabled=!!syncChoice();
  text('manage-data',(enabled?'Sync on':saved?'Saved on this device':'Session only')+' · Privacy & data');
  text('remember',saved?'Stop remembering practice':'Remember practice on this device');
  text('device-state',(owner?'Your account':'Guest')+' · '+(saved?
    'This device keeps history, bests, settings and downloaded passages until cleared.':
    'Session only. Closing or reloading discards temporary lessons. Previously saved files remain until cleared.'));
  $('cloud-tools').hidden=!owner;
  text('sync-toggle',enabled?'Pause sync':'Enable sync');
  $('sync-now').hidden=!enabled;
  if(!owner)text('storage-note',saved?'Saved on this device.':'Session only · choose storage in Account & data.');
}
function decide(title,copy,label){
  const dlg=$('decision');
  text('decision-title',title);text('decision-copy',copy);text('accept',label);
  return new Promise(resolve=>{
    dlg.returnValue='';
    dlg.onclose=()=>resolve(dlg.returnValue==='yes');
    $('accept').onclick=()=>dlg.close('yes');
    $('decline').onclick=()=>dlg.close('no');
    dlg.showModal();$('decline').focus();
  });
}
async function pauseSync(){
  pauseLocal();
  if(owner) {
    // Withdrawal takes effect locally even if the server cannot be reached.
    localStorage.setItem(syncKey+'.pause','1');
    await privacy('pause');
    localStorage.removeItem(syncKey+'.pause');
  }
}
function clearPassages(){
  stopDownloads();prefs.online=false;
  localStorage.removeItem(profileKey(shelfKey));localStorage.removeItem(profileKey(memoryKey));
  const key=profileKey('preferences');
  if(getChoice(key))localStorage.setItem(key,JSON.stringify({...JSON.parse(getChoice(key)),online:false}));
}
async function clearDevice(forget,deleted=false){
  if(owner&&!deleted){pauseLocal();localStorage.setItem(syncKey+'.pause','1');if(navigator.onLine)try{await pauseSync()}catch{}}
  if(syncTask)await syncTask;
  if(dbConnection)(await dbConnection).close();
  dbConnection=null;
  await new Promise((resolve,reject)=>{
    const del=indexedDB.deleteDatabase(owner?'tilde-practice-'+owner:'tilde-practice');
    del.onsuccess=resolve;del.onerror=reject;
    del.onblocked=()=>message('Close other Tilde tabs to finish clearing this history.');
  });
  unsaved.clear();removeKeys(journalPrefix);localStorage.removeItem(profileKey(coachKey));pending.delete(coachKey);localStorage.removeItem(profileKey('bests'));
  localStorage.removeItem(profileKey(memoryKey));
  if(forget){
    clearPassages();localStorage.removeItem(profileKey('preferences'));
    localStorage.removeItem(preferenceKey);
    if(owner){
      if(!deleted)try{await client.auth.signOut({scope:'local'})}catch{}
      for(const suffix of ['','-code-verifier','-user'])localStorage.removeItem(sessionKey+suffix);
      sessionStorage.removeItem(sessionKey+'.pending');
      localStorage.removeItem(syncKey+'.pause');
    }
  }
  const key='tilde.reset.'+(owner||'guest');
  localStorage.setItem(key,String(Date.now()));localStorage.removeItem(key);
  location.reload();
}
function sendJSON(data){
  const output=JSON.stringify({format:'tilde-2.0.2',created:new Date().toISOString(),...data},null,2);
  if(desktop){window.chrome.webview.postMessage('json:'+output);return}
  const anchor=document.createElement('a');
  const url=URL.createObjectURL(new Blob([output],{type:'application/json'}));
  anchor.href=url;anchor.download='tilde-'+data.scope+'.json';anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function exportProfile(cloud){
  if(!await decide('Export personal data?','Anyone with the JSON file can read it. Keep it private. This action does not turn on sync.','Export'))return;
  const lessons=[];
  if(cloud){
    const user=checked(await client.auth.getUser()).user;
    if(user?.id!==owner)throw Error();
    const choice=await privacy();
    let last='';
    for(;;){
      stillOwner();
      let q=client.from('tilde_lessons').select('id,summary,details,created_at').eq('owner',owner).order('id').limit(10);
      if(last)q=q.gt('id',last);
      const rows=checked(await q);
      for(const row of rows){
        if(!uuid(row.id)||row.id<=last)throw Error();
        last=row.id;lessons.push(row);
      }
      if(rows.length<10)break;
    }
    const profile=user.user_metadata||{};
    stillOwner();
    sendJSON({scope:'cloud',account:{id:owner,email:user.email,created:user.created_at,
      lastSignIn:user.last_sign_in_at,name:profile.full_name,picture:profile.avatar_url,googleId:profile.sub},
      choice,lessons,recipients:['Google (sign-in)','Supabase (accounts and lessons)']});
  }else{
    const saved=rememberPractice();
    if(saved){
      const db=await database();
      for(const summary of await allLessons())lessons.push({summary,details:unsaved.get(summary.id)?.details||await loadRecords(db,'details',summary.id)});
    }else lessons.push(...unsaved.values());
    sendJSON({scope:'device',profile:owner||'guest',persistent:saved,preferences:prefs,bests:storage.read('bests'),
      coach:coachMemory(),reading:storage.read(memoryKey),passages:storage.read(shelfKey),lessons});
  }
}
function initPrivacy(){
  updateChoices();
  document.querySelectorAll('[data-read]').forEach(btn=>btn.onclick=()=>{
    const dlg=$('legal-'+btn.dataset.read);dlg.showModal();dlg.scrollTop=0;
  });
  document.querySelectorAll('.legal-dialog button').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
  const on=(id,fn)=>$(id).onclick=()=>perform(fn);
  on('remember',async()=>{
    const before=rememberPractice();
    if(!await decide(before?'Stop saving here?':'Remember practice?',before?
      'This turns off sync and cancels queued uploads here. Previously saved data stays until cleared. The app will reload.':
      'Save history, scores, preferences and any downloaded chapters in this profile until cleared. Reloading discards temporary lessons. Export them first if needed.',before?'Stop saving':'Remember'))return;
    if(before&&owner){try{await pauseSync()}catch{}}
    if(before)localStorage.removeItem(preferenceKey);else localStorage.setItem(preferenceKey,'2.0.2');
    location.reload();
  });
  on('sync-toggle',async()=>{
    if(syncChoice()){await pauseSync();message('Sync paused on this device.');return}
    if(!await decide('Enable cloud sync?','For adults 18+ only. By selecting “Enable sync” you confirm you are 18 or older and agree to store practice locally and sync future lessons with Supabase. Existing cloud history downloads here. Earlier local lessons stay here. Pause any time. See Privacy policy and Terms of service.','Enable sync'))return;
    const current=await privacy();
    const consent=await privacy('enable-adult-2.0.2',current.epoch);
    if(!consent.enabled||current.epoch!==consent.epoch)throw Error();
    localStorage.setItem(preferenceKey,'2.0.2');
    localStorage.removeItem(syncKey+'.pause');
    localStorage.setItem(syncKey,consent.epoch+':'+crypto.randomUUID());
    updateChoices();message('Sync enabled.');nextSync=0;syncLessons();
  });
  on('clear-books',async()=>{
    if(!await decide('Clear downloaded passages?','Fetching switches off. Saved lessons keep their passages. Reloading ends temporary practice.','Clear passages'))return;
    clearPassages();location.reload();
  });
  for(const forget of [true,false]){
    on(forget?'forget':'clear-device',async()=>{
      if(await decide(forget?'Forget this profile?':'Clear local history?',
        'This erases practice history, bests and queued uploads for this profile here. Sync stops here. Cloud data and other profiles stay unchanged. '+
        (forget?'Settings and downloads are cleared too. You will be signed out locally.':'Settings and downloads stay. Enabling sync can download cloud history again.'),forget?'Forget profile':'Clear local history'))await clearDevice(forget);
    });
  }
  on('export-device',()=>exportProfile(false));
  on('export-cloud',()=>exportProfile(true));
  on('disconnect',async()=>{
    await decide('Disconnect Google','In your browser visit myaccount.google.com/connections. Choose the Tilde or Supabase connection and remove access. Sign out on each device too. To delete Tilde data, delete the account here before disconnecting.','Got it');
    message('');
  });
  for(const erase of [false,true])on(erase?'erase-account':'clear-cloud',async()=>{
    const status=await privacy();
    const confirmed=await decide(erase?'Delete your Tilde account?':'Delete all cloud history?',
      'Sign in within the last 10 minutes. This permanently removes synced lessons and stops uploads on all devices. '+
      (erase?'Your Tilde account and this local profile are erased. Your Google account is unaffected.':'Your account and local lessons stay. ')+
      'Other devices may retain local copies. This cannot be undone.',erase?'Delete account':'Delete cloud history');
    if(!confirmed){message('Cancelled.');return}
    pauseLocal();
    if(syncTask)await syncTask;
    await privacy(erase?'delete-account':'clear-history',status.epoch);
    if(erase)await clearDevice(true,true);
    else message('Cloud lessons deleted. Local copies remain. Sync is off.');
  });
  window.addEventListener('storage',e=>{
    if(e.key==='tilde.reset.'+(owner||'guest')||e.key===preferenceKey)location.reload();
    if(owner&&e.key===syncKey){updateChoices();if(!syncChoice())syncStatus('Sync off')}
  });
  const retryPause=()=>{if(owner&&!syncChoice()&&getChoice(syncKey+'.pause'))pauseSync().catch(()=>{})};
  window.addEventListener('online',retryPause);retryPause();
}
