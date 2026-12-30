// Practice records live in this browser only. List queries never load
// the stored passages and graphs, and no individual input events are saved.
const practice = $('practice');
const journalPrefix = owner ? 'tilde.account.'+owner+'.lesson.' : 'tilde.lesson.v1.';
const unsaved = new Map();
const volatile = new Set();
let dbConnection, unavailable = false;
function database() {
  if (!dbConnection) dbConnection = new Promise((resolve, reject) => {
    const request = indexedDB.open(owner ? 'tilde-practice-'+owner : 'tilde-practice', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('lessons', {keyPath:'id'});
      request.result.createObjectStore('details', {keyPath:'id'});
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbConnection = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('History is unavailable.'));
  }).catch(error => { dbConnection = null; throw error; });
  return dbConnection;
}
function loadRecords(db, name, id) {
  return new Promise((resolve,reject) => {
    const store = db.transaction(name).objectStore(name);
    const req = id ? store.get(id) : store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function validSummary(row) {
  return row && typeof row.id === 'string' && (modes.includes(row.mode) || row.mode==='focus') &&
    (row.mode !== 'time' || times.includes(row.length)) &&
    (row.mode !== 'words' || counts.includes(row.length)) &&
    [row.date,row.ms,row.wpm,row.raw,row.accuracy,row.errors,row.words,row.hits,row.correct,row.skipped].every(n => Number.isFinite(n) && n >= 0) &&
    row.date < 8640000000000000 && row.accuracy <= 100;
}
function validDetail(info) {
  return Array.isArray(info?.passages) && info.passages.length &&
    info.passages.every(line => typeof line === 'string' && line.trim()) &&
    Array.isArray(info.samples) && info.samples.length > 1 &&
    info.samples.every(p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && n >= 0)) &&
    info.samples.at(-1)[0] > 0;
}
function updateWarning() {
  const note = volatile.size ? 'Some lessons are available only in this tab. Export your stats before closing it.' :
    unavailable ? 'Browser storage is restricted. Only locally available lessons are shown.' : '';
  text('log-warning', note);
  $('log-warning').hidden = !note;
}
async function persistLesson({summary,details}, downloaded=false) {
  const id = summary.id;
  if (!rememberPractice()) return;
  try {
    const db = await database();
    await new Promise((resolve,reject) => {
      const tx = db.transaction(['lessons','details'],'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
      tx.objectStore('lessons').put(summary);
      tx.objectStore('details').put(details);
    });
    try { localStorage.removeItem(journalPrefix + id); } catch {}
    if(owner && !downloaded) scheduleSync();
    unsaved.delete(id);
    volatile.delete(id);
  } catch {
    if(downloaded) throw Error('Local write failed');
    if (volatile.has(id) && state?.lessonId === id && state.phase === 'finished') {
      $('score-note').hidden = false;
      const warning = 'This lesson is available in this tab only.';
      if (!$('score-note').textContent.includes(warning)) text('score-note', ($('score-note').textContent + ' ' + warning).trim());
    }
  }
  updateWarning();
}
function fallbackLessonId(){
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  return Array.from(b,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
}
function saveLesson(ms, score, samples) {
  if (state.run || state.lessonId) return;
  const id = state.lessonId = crypto.randomUUID?.() || fallbackLessonId();
  const summary = {
    id, date:Date.now(), mode:prefs.mode,
    length:prefs.mode === 'time' ? prefs.time : prefs.mode === 'words' ? prefs.count : 0,
    ms, ...score, letters:state.letters, hits:state.hits, correct:state.correct, skipped:state.skipped,
    words:state.index + Number(!endless() || correctWord(current()))
  };
  const record = {summary, details:{id, books:state.books.slice(), passages:state.passages.slice(), reached:current().group + 1, samples}};
  unsaved.set(id, record);
  if (!rememberPractice()) return;
  queueNewLesson(id);
  // Journal first to survive closing the file before the transaction finishes.
  // If IndexedDB is unavailable this copy remains the persistent fallback.
  try { localStorage.setItem(journalPrefix + id, JSON.stringify(record)); }
  catch { volatile.add(id); }
  persistLesson(record);
}
function restoreJournal() {
  if (!rememberPractice()) return;
  const rows = [];
  try {
    for (let i=0; i<localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(journalPrefix)) continue;
      try {
        const entry = JSON.parse(localStorage.getItem(key));
        if (!validSummary(entry?.summary) || !validDetail(entry.details) ||
            entry.details.id !== entry.summary.id || key !== journalPrefix + entry.summary.id) continue;
        rows.push(entry);
      } catch {}
    }
  } catch {}
  for (const row of rows) unsaved.set(row.summary.id, row);
}
// Read bounded batches on the welcome screen. Avoid a full sort and stop
// immediately if practice starts. The original v1 store is keyed by UUID.
async function latestSummary() {
  restoreJournal();
  let latest;
  function consider(row) {
    if (validSummary(row) && (!latest || row.date > latest.date)) latest = row;
  }
  for (const item of unsaved.values()) consider(item.summary);
  try {
    const db = await database();
    let after;
    while (onHome() && rememberPractice()) {
      const rows = await new Promise((resolve,reject) => {
        const store = db.transaction('lessons').objectStore('lessons');
        const request = store.getAll(after, 128);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const row of rows) consider(row);
      if (rows.length < 128) break;
      after = IDBKeyRange.lowerBound(rows.at(-1).id, true);
    }
  } catch { /* Local records may be unavailable. */ }
  return latest;
}
async function allLessons() {
  restoreJournal();
  const pendingCopies = Array.from(unsaved.values());
  const index = new Map();
  if (!rememberPractice()) return pendingCopies.map(r=>r.summary).sort((a,b)=>b.date-a.date);
  try {
    const stored = await loadRecords(await database(), 'lessons');
    for (const row of stored) if (validSummary(row)) index.set(row.id, row);
    unavailable = false;
    for (const row of pendingCopies) persistLesson(row);
  } catch { unavailable = true; }
  for (const row of pendingCopies) index.set(row.summary.id, row.summary);
  updateWarning();
  return Array.from(index.values()).sort((a,b) => b.date - a.date);
}
const log = { all:[], visible:[], filter:'all', page:0, size:7, active:null, info:null, confirm:false, request:0 };
const lessonName = row => row.mode === 'time' ? row.length+'s' : row.mode === 'words' ? row.length+' words' : row.mode;
const logTime = ms => {
  if (ms < 1000) return '<1s';
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return seconds + 's';
  const min = Math.floor(seconds / 60);
  if (min < 60) return min + 'm ' + (seconds % 60) + 's';
  return Math.floor(min / 60) + 'h ' + (min % 60) + 'm';
};
const dateFormats = [false,true].map(full=>new Intl.DateTimeFormat(undefined,full ?
  {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'} :
  {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));
const logDate = (date,full=false) => dateFormats[Number(full)].format(date);

function drawTrend() {
  const items = log.visible.slice(0,20).reverse();
  $('trend').hidden = items.length < 2;
  if (items.length < 2) return;
  const svg = $('trend-chart');
  const width = svg.clientWidth, height = svg.clientHeight;
  if (!width || !height) return;
  const metric = $('trend-type').value;
  const unit = metric==='accuracy' ? '%' : ' wpm';
  const values = items.map(r => r[metric]);
  const high = Math.max(...values), low = Math.min(...values);
  text('trend-label','last ' + items.length + ' lessons');
  text('trend-high','peak ' + high + unit);
  const range = Math.max(10, high-low);
  const points = values.map((n,i)=>[6 + i * (width-12)/(values.length-1), height/2 - (n - (high+low)/2) * (height-20)/range]);
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  svg.replaceChildren();
  function add(tag,attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    svg.append(node);
    return node;
  }
  for (const y of [10,height/2,height-10]) add('line',{x1:6,x2:width-6,y1:y,y2:y,class:'guide'});
  const line = add('polyline',{points:points.map(p=>p.join(',')).join(' '),pathLength:1});
  animate(line,[{strokeDasharray:'1 1',strokeDashoffset:1},{strokeDasharray:'1 1',strokeDashoffset:0}],{duration:500});
  points.forEach(([cx,cy],i)=>{
    const dot=add('circle',{cx,cy,r:i===points.length-1?4:3});
    const label=document.createElementNS('http://www.w3.org/2000/svg','title');
    label.textContent=logDate(items[i].date)+' · '+values[i]+unit;
    dot.append(label);
  });
  svg.setAttribute('aria-label',metric + ', oldest to newest: '+values.join(', '));
}
function showPage() {
  const first = log.page * log.size;
  const list = $('lesson-items');
  list.replaceChildren();
  for (const item of log.visible.slice(first,first+log.size)) {
    const row = button('',()=>openLesson(item,row));
    row.className='log-grid lesson-row';
    const date = logDate(item.date).replace(/ (AM|PM)$/i,'\u00a0$1');
    row.setAttribute('aria-label',logDate(item.date,true)+', '+lessonName(item)+', '+item.wpm+' words per minute, '+item.accuracy+'% accuracy, '+item.errors+' errors');
    for (const value of [date,lessonName(item),item.wpm,item.accuracy+'%',item.errors,'›']) {
      const cell=document.createElement('span');
      cell.textContent=value;
      row.append(cell);
    }
    list.append(row);
  }
  const pages=Math.ceil(log.visible.length / log.size);
  $('log-pages').hidden = pages <= 1;
  $('previous-page').disabled=!log.page;
  $('next-page').disabled=log.page + 1 >= pages;
  text('page-count',(log.page + 1)+' / '+pages);
}
let insightsPending = false;
function showInsights() {
  if (insightsPending && $('insights').open && practice.open && log.visible.length) {
    insightsPending = false;
    renderProgress(log.visible);
  }
}
function filterLessons() {
  const days = Number($('date-filter').value);
  const since = new Date();
  since.setHours(0,0,0,0);
  since.setDate(since.getDate() - days + 1);
  for (const btn of $('filter-modes').children) alt(btn, log.filter===btn.dataset.filter);
  const term=$('lesson-search').value.trim().toLowerCase();
  log.visible = log.all.filter(r=>(log.filter==='all'||r.mode===log.filter) && (!days||r.date>=since.getTime()) &&
    (!term || (r.mode+' '+lessonName(r)+' '+r.wpm+' wpm '+logDate(r.date)).toLowerCase().includes(term)));
  const n=log.visible.length;
  log.page=0;
  $('history-search').hidden=$('log-filters').hidden=!log.all.length;
  $('log-empty').hidden=!!n;
  $('log-data').hidden=$('log-export').hidden=!n;
  if (!n) {
    text('empty-title',log.all.length?'no matching lessons':'no lessons yet');
    text('empty-copy',log.all.length?'Try another mode or date range.':'Finish a test to see your speed, accuracy and practice time here.');
    text('empty-action',log.all.length?'reset filters':state?.phase==='paused'?'resume practice':'start typing');
    return;
  }
  const sum=field=>log.visible.reduce((a,row)=>a+row[field],0);
  text('lesson-total',n.toLocaleString());
  text('mean-speed',Math.round(sum('wpm')/n));
  text('mean-accuracy',(Math.round(sum('accuracy')*10/n)/10)+'%');
  text('total-time',logTime(sum('ms')));
  insightsPending = true;
  showInsights();
  showPage();
  drawTrend();
}
function cancelReplay() {
  log.confirm=false;
  $('lesson-warning').hidden=$('keep-test').hidden=true;
  text('practice-again','practice again');
}
async function openLesson(item,row) {
  const request = ++log.request;
  log.active=item;
  log.row=row;
  log.scroll=practice.scrollTop;
  log.info=null;
  cancelReplay();
  $('log-list').hidden=true;
  $('lesson').hidden=false;
  $('lesson-chart').hidden=true;
  $('practice-again').hidden=true;
  text('lesson-text','');
  text('lesson-credit','');
  text('lesson-name',item.mode==='time' ? 'timed · ' + item.length + ' seconds' : lessonName(item)+' · '+durationLabel(item.ms || .01));
  text('lesson-date',logDate(item.date,true));
  text('lesson-wpm',item.wpm);
  text('lesson-accuracy',item.accuracy+'%');
  text('lesson-raw',item.raw);
  text('lesson-errors',item.errors);
  text('lesson-counts',[item.words+(item.words===1?' word':' words'),item.correct+' matched characters',item.hits+' typed characters',item.skipped+' skipped'].join(' · '));
  practice.scrollTop=0;
  $('all-lessons').focus({preventScroll:true});
  let info=unsaved.get(item.id)?.details;
  if (!info) {
    try { info=await loadRecords(await database(),'details',item.id); } catch {}
  }
  if (request!==log.request || !practice.open) return;
  if (!validDetail(info)) {
    text('lesson-text','The passage and speed chart are unavailable for this lesson.');
    return;
  }
  log.info=info;
  text('lesson-credit',readingCredit(info.books,info.reached || 1));
  $('lesson-chart').hidden=false;
  $('practice-again').hidden=false;
  text('lesson-text',info.passages.slice(0,info.reached || 1).join('\n\n'));
  drawChart(true,$('lesson-chart'),info.samples);
}
function backToList() {
  log.request++;
  log.active=log.info=null;
  $('lesson').hidden=true;
  $('log-list').hidden=false;
  log.row?.focus({preventScroll:true});
  practice.scrollTop=log.scroll||0;
  drawTrend();
}
function replay() {
  if (!log.active || !log.info) return;
  if (state?.phase==='paused' && !log.confirm) {
    log.confirm=true;
    text('lesson-warning','Starting this lesson will discard your paused test.');
    $('lesson-warning').hidden=$('keep-test').hidden=false;
    text('practice-again','start lesson');
    return;
  }
  const {mode,length}=log.active;
  prefs.mode=mode;
  if (mode==='words') prefs.count=length;
  if (mode==='time') prefs.time=length;
  save();
  const {passages:source,books}=log.info;
  log.pointer=true;
  practice.close();
  $('welcome').hidden=true; $('page').hidden=false; $('settings-start').hidden=true;
  reset({source,books,run:{kind:'retry',label:'Replay'}});
}
function exportLessons() {
  const fields=['Completed (UTC)','Mode','Test','Active seconds','WPM','Accuracy (%)','Raw WPM','Errors','Words','Matched characters','Attempts','Skipped letters'];
  const records=log.visible.map(r=>[new Date(r.date).toISOString(),r.mode,lessonName(r),(r.ms/1000).toFixed(3),r.wpm,r.accuracy,r.raw,r.errors,r.words,r.correct,r.hits,r.skipped]);
  const csv=[fields,...records].map(row=>row.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  link.download='tilde-practice-'+new Date().toISOString().slice(0,10)+'.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
async function openHistory(event) {
    log.opener=event.currentTarget;
    modalOrigin(practice,log.opener);
    $('lesson-search').value='';
    $('history-search').hidden=true;
    $('history-loading').hidden=false;
    log.pointer=!!event.detail;
    closeCounts();
    pause();
    capture.blur();
    log.active=log.info=null;
    const request=++log.request;
    $('lesson').hidden=true;
    $('log-list').hidden=false;
    $('log-empty').hidden=$('log-data').hidden=$('log-filters').hidden=$('log-export').hidden=true;
    log.filter='all';
    $('date-filter').value='0';
    practice.showModal();
    practice.scrollTop=0;
    if(owner) scheduleSync();
    const rows=await allLessons();
    if (!practice.open || request!==log.request) return;
    $('history-loading').hidden=true;
    log.all=rows;
    filterLessons();
}
function initHistory() {
  $('insights').addEventListener('toggle',showInsights);
  $('history-open').onclick=openHistory;
  let searchTimer;
  $('lesson-search').oninput=()=>{
    clearTimeout(searchTimer);
    searchTimer=setTimeout(()=>{if(practice.open)filterLessons()},100);
  };
  $('history-close').onclick=()=>practice.close();
  practice.addEventListener('click',event=>{if(event.target===practice)practice.close()});
  practice.addEventListener('cancel',event=>{
    if (!$('lesson').hidden) { event.preventDefault();backToList(); }
  });
  practice.addEventListener('close',()=>{
    log.request++;
    clearTimeout(searchTimer);
    log.info=log.active=log.row=null;
    insightsPending=false;
    log.all=log.visible=[];
    $('lesson-items').replaceChildren();
    if(onHome())log.opener?.focus({preventScroll:true});
    else if (log.pointer) returnToTest();
    else $('history-open').focus({preventScroll:true});
  });
  for (const btn of $('filter-modes').children) btn.onclick=()=>{log.filter=btn.dataset.filter;filterLessons()};
  $('trend-type').onchange=()=>drawTrend();
  $('date-filter').onchange=filterLessons;
  $('empty-action').onclick=()=>{
    if (!log.all.length) { log.pointer=true; practice.close();if(onHome()) startPractice();return; }
    $('lesson-search').value='';
    log.filter='all';$('date-filter').value='0';filterLessons();
    $('filter-modes').firstElementChild.focus({preventScroll:true});
  };
  $('previous-page').onclick=()=>{ if(log.page>0){log.page--;showPage();$('lesson-items').firstElementChild.focus()} };
  $('next-page').onclick=()=>{ if((log.page+1)*log.size<log.visible.length){log.page++;showPage();$('lesson-items').firstElementChild.focus()} };
  $('all-lessons').onclick=backToList;
  $('practice-again').onclick=replay;
  $('keep-test').onclick=cancelReplay;
  $('log-export').onclick=exportLessons;
  new ResizeObserver(()=>{
    if (!practice.open) return;
    if (log.info) drawChart(false,$('lesson-chart'),log.info.samples);
    else if (!$('log-list').hidden && log.visible.length) drawTrend();
  }).observe(practice);
  restoreJournal();
  for (const record of unsaved.values()) persistLesson(record);
}
