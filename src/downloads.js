// Requests are independent of typed text, scores and lesson records.
const shelfData = storage.read(shelfKey);
const recentIDs = Array.isArray(shelfData.recent) ? shelfData.recent.filter(id=>catalog.has(id)).slice(-catalog.size+1) : [];
let download = null, refreshTimer, failures = 0, kept = true, loadingCache = false;
function showShelf() {
  const n = shelf.length;
  const saved = n===0 ? 'built-in texts' : n+(n===1 ? ' chapter' : ' chapters')+(kept?' saved':' in memory');
  let status = !prefs.online ? 'off' : !navigator.onLine ? 'offline' : download ? 'fetching' : failures ? 'retry later' : '';
  $('toggle-online').setAttribute('aria-checked', String(prefs.online));
  text('book-status', [status,saved].filter(Boolean).join(' · '));
}
function storeShelf() {
  kept = storage.save(shelfKey,{
    recent:recentIDs,
    chapters:shelf.map(({id, paragraphs})=>({id,paragraphs}))
  });
}
function nextChapter() {
  const skip = new Set([...recentIDs,...shelf.map(x=>x.id)]);
  let options = Array.from(catalog.values()).filter(item=>!skip.has(item.id));
  if (!options.length) {
    recentIDs.splice(0,recentIDs.length-12);
    options = Array.from(catalog.values()).filter(item=>!recentIDs.includes(item.id) && !shelf.some(ch=>ch.id===item.id));
  }
  const recentBooks = new Set(recentIDs.slice(-4).map(id=>catalog.get(id)?.repo));
  const fresh = options.filter(item=>!recentBooks.has(item.repo));
  const list = fresh.length ? fresh : options;
  return list[Math.floor(Math.random()*list.length)];
}
async function readChapter(response) {
  const max = 128 * 1024;
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length'))>max ||
      !/^text\/plain\b/i.test(response.headers.get('Content-Type') || '')) throw Error('Unavailable text');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let data = '', size = 0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size>max) { await reader.cancel(); throw Error('Text too large'); }
      data += decoder.decode(value,{stream:true});
    }
    return data + decoder.decode();
  } finally { reader.releaseLock(); }
}
function scheduleChapter(delay) {
  clearTimeout(refreshTimer);
  if (!studio.open && !state?.run && prefs.online && !document.hidden && navigator.onLine && !download && !loadingCache) refreshTimer = setTimeout(fetchChapter,delay);
  showShelf();
}
function stopDownloads() {
  clearTimeout(refreshTimer);
  if (download) { download.abort(); download = null; }
  showShelf();
}
async function fetchChapter() {
  if (studio.open || state?.run || document.hidden || !prefs.online || !navigator.onLine || download) return;
  const controller = download = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),10000);
  showShelf();
  try {
    const item = nextChapter();
    recentIDs.push(item.id);
    if (recentIDs.length>catalog.size) recentIDs.shift();
    const response = await fetch(item.url, {
      mode:'cors', method:'GET', credentials:'omit', referrerPolicy:'no-referrer',
      redirect:'error', signal:controller.signal, cache:'no-store', priority:'low'
    });
    const data = await readChapter(response);
    if (download!==controller || !prefs.online || controller.signal.aborted) return;
    const chapter = getChapter({id:item.id,paragraphs:extractChapter(data)});
    if (!chapter || shelf.some(ch=>ch.paragraphs[0]===chapter.paragraphs[0] &&
        ch.paragraphs.join(' ')===chapter.paragraphs.join(' '))) throw Error('No fresh prose');
    shelf.unshift(chapter);
    shelf.length = Math.min(shelf.length,shelfLimit);
    storeShelf();
    failures = 0;
  } catch {
    // A failed download never blocks practice or replaces a saved chapter.
    if (controller===download) failures++;
    controller.abort();
  } finally {
    clearTimeout(timeout);
    if (download===controller) {
      download = null;
      // Prime a small buffer, then fetch at most one chapter every ten minutes.
      const retry = [5000,30000,120000,600000][Math.min(3,failures-1)];
      scheduleChapter(failures ? retry : shelf.length<3 ? 15000 : 600000);
    }
  }
}
function initReading() {
  $('toggle-online').onclick = () => {
    prefs.online = !prefs.online;
    save();
    failures = 0;
    if (prefs.online) scheduleChapter(0);
    else stopDownloads();
  };
  window.addEventListener('storage',e=>{
    if (e.key!==profileKey('preferences') || !e.newValue) return;
    let saved;
    try { saved = JSON.parse(e.newValue); } catch { return; }
    if (saved?.fetchApproved!=='2.0.2'||typeof saved?.online!=='boolean' || prefs.online===saved.online) return;
    prefs.online = saved.online;
    if (prefs.online) scheduleChapter(1000);
    else stopDownloads();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? stopDownloads() : scheduleChapter(300));
  window.addEventListener('offline',stopDownloads);
  window.addEventListener('online',()=>scheduleChapter(300));
  window.addEventListener('pagehide',stopDownloads);
  window.addEventListener('pageshow',e=>{ if (e.persisted) scheduleChapter(0); });
  const savedChapters = Array.isArray(shelfData.chapters) ? shelfData.chapters.slice(0,shelfLimit) : [];
  function restore() {
    if (savedChapters.length) {
      const chapter = getChapter(savedChapters.shift());
      if (chapter && !shelf.some(ch=>ch.id===chapter.id)) shelf.push(chapter);
    }
    loadingCache = !!savedChapters.length;
    if (loadingCache) {
      showShelf();
      setTimeout(restore,0);
    } else scheduleChapter(0);
  }
  restore();
}
