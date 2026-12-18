const shelfKey = 'books.1', memoryKey = 'read.1';
const shelfLimit = 12;
const memory = storage.read(memoryKey);
const recently = new Map((Array.isArray(memory.starts) ? memory.starts : [])
  .filter(s=>typeof s === 'string').slice(-400).map((s,i)=>[s,i+1]));
let order = 400, lastBook = memory.last || '';
const fingerprint = line => line.toLowerCase().replace(/[^a-z ]/g,'').split(' ',9).join(' ');
const remember = (line, id) => {
  const start = fingerprint(line);
  recently.delete(start);
  recently.set(start,++order);
  if (recently.size > 400) recently.delete(recently.keys().next().value);
  lastBook = id || '';
  storage.save(memoryKey,{starts:[...recently.keys()],last:lastBook});
};
function cleanParagraph(markup) {
  if (markup.length>6000 || /<(?!\/?(?:em|i|b|strong|abbr|span|cite|q|small)\b)/i.test(markup)) return '';
  const para = markup.replace(/<[^>]*>/g,'').normalize('NFKD')
    .replace(/[\u0300-\u036f\u00ad\u200b\u2060\ufeff]/g,'')
    .replace(/&amp;/g,' and ').replace(/&(?:apos|#39);|[‘’]/g,"'")
    .replace(/[“”"]/g,'').replace(/[‐‑‒–—−-]/g,' ')
    .replace(/\b(Mr|Mrs|Ms|Dr|St|Prof|Capt|Jr|Sr)\./g,'$1')
    .replace(/\s+/g,' ').trim();
  if (!/^[A-Z][a-zA-Z .,;:!?'()]+[.!?]$/.test(para) || /\.{2}|[a-z]{17}|[!.?]{3}/i.test(para)) return '';
  if (/\b(?:https?|www|copyright|download|subscribe|gutenberg|ebook|advertisement|suicid\w*|murder\w*|kill(?:ed|ing)?|bloody|nigg\w*|negro\w*|drunk\w*|tobacco|cigaret\w*|whisk(?:e)?y|slaves?|savage\w*|idiot\w*|damn\w*)\b/i.test(para)) return '';
  return para;
}
function extractChapter(data) {
  if (!/epub:type="chapter(?: |")/.test(data) || !data.includes('</html>') ||
      /<(?:script|iframe|object|form|style|embed|textarea)\b/i.test(data)) return [];
  const paragraphs = [];
  let chars = 0;
  for (const found of data.matchAll(/<p>([^]*?)<\/p>/gi)) {
    const para = cleanParagraph(found[1]);
    if (!para && !paragraphs.at(-1)) continue;
    chars += para.length;
    if (chars > 40000 || paragraphs.length >= 400) break;
    // Blank entries mark boundaries. Do not form an excerpt across rejected text.
    paragraphs.push(para);
  }
  return paragraphs;
}
function basicText(s) {
  return s.toLowerCase().replace(/\bwon't\b/g,'will not').replace(/\bcan't\b/g,'cannot')
    .replace(/\bshan't\b/g,'shall not').replace(/n't\b/g,' not').replace(/'re\b/g,' are')
    .replace(/'ve\b/g,' have').replace(/'ll\b/g,' will').replace(/\bi'm\b/g,'i am')
    .replace(/\b(it|there|here|what|he|she|that|who|how)'s\b/g,'$1 is')
    .replace(/[^a-z ]/g,'').replace(/\s+/g,' ').trim();
}
const sentenceSplitter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('en',{granularity:'sentence'}) : null;
function sentences(p) {
  return sentenceSplitter ? Array.from(sentenceSplitter.segment(p),part=>part.segment.trim()) : p.split(/(?<=[.!?]) +/);
}
function newIndex() {
  return {long:[], quote:[], 10:[], 25:[], 50:[], 100:[]};
}
function addChoice(index, mode, line, id, next=null) {
  const entry = {line,id, start:fingerprint(line), next};
  index[mode].push(entry);
  return entry;
}
function indexChapter(index, id, paragraphs) {
  let buffer = [], group = [], previous = null;
  function endGroup() {
    if (!group.length) return;
    const part = addChoice(index,'long',group.join(' '),id);
    if (previous) previous.next = part;
    previous = part;
    group = [];
  }
  function endRun() {
    if (group.length && group.join(' ').split(' ').length < 25) {
      if (previous) previous.line += ' '+group.join(' ');
      group = [];
    }
    endGroup();
    previous = null;
    buffer = [];
  }
  for (const para of paragraphs) {
    if (!para) { endRun(); continue; }
    for (const sentence of sentences(para)) {
      const line = basicText(sentence);
      if (!line) continue;
      const size = line.split(' ').length;
      if (size>=9 && size<=24 && /^[A-Z][a-zA-Z ,']+\.$/.test(sentence) && !/[a-zA-Z']{15}/.test(sentence)) {
        addChoice(index,'quote',sentence,id);
      }
      // Sum successive complete sentences, retaining their original order.
      buffer.push({line,size});
      let words = 0;
      for (let i=buffer.length-1; i>=0; i--) {
        words += buffer[i].size;
        if (words>100) { buffer = buffer.slice(i+1); break; }
        if (counts.includes(words)) addChoice(index,words,buffer.slice(i).map(x=>x.line).join(' '),id);
      }
      group.push(line);
      if (group.join(' ').split(' ').length >= 135) endGroup();
    }
    if (group.join(' ').split(' ').length >= 60) endGroup();
  }
  endRun();
}
const builtIn = newIndex();
for (const story of stories) indexChapter(builtIn,'',[story]);
for (const line of passages) addChoice(builtIn,'long',line,'');
for (const line of quotes) addChoice(builtIn,'quote',line,'');
const shelf = [];
function getChapter(item) {
  if (!item || !catalog.has(item.id) || !Array.isArray(item.paragraphs) || item.paragraphs.length>400) return;
  if (!item.paragraphs.every(p=>typeof p==='string' && p.length<6500 && /^[a-zA-Z .,;:!?'()]*$/.test(p))) return;
  const index = newIndex();
  indexChapter(index,item.id,item.paragraphs);
  if (index.long.length) return {id:item.id, paragraphs:item.paragraphs, index};
}
function chooseText() {
  const mode = prefs.mode === 'quote' ? 'quote' : prefs.mode === 'words' ? prefs.count : 'long';
  const savedText = shelf.flatMap(item=>item.index[mode]);
  const local = builtIn[mode];
  const available = item => !recently.has(item.start) && !state.reserved.has(item.start);
  let pool = savedText.filter(available);
  if (!pool.length) {
    pool = local.filter(available);
    if (mode==='long') {
      const storiesLeft = pool.filter(item=>item.line.split(' ').length>=60);
      if (storiesLeft.length) pool = storiesLeft;
    }
  }
  if (!pool.length) {
    pool = [...savedText, ...local].filter(item=>!state.reserved.has(item.start));
    if (!pool.length) pool = [...savedText,...local];
    pool.sort((a,b)=>(recently.get(a.start)||0)-(recently.get(b.start)||0));
    pool = pool.slice(0,Math.max(1,Math.floor(pool.length/4)));
  }
  const different = pool.filter(entry=>entry.id!==lastBook);
  if (different.length) pool = different;
  return pool[Math.floor(Math.random()*pool.length)];
}
function extendReading() {
  const pick = state.nextPart || chooseText();
  state.passages.push(pick.line);
  state.books.push(pick.id);
  state.reserved.add(pick.start);
  state.nextPart = pick.next;
}
function readingCredit(books, reached) {
  const credits = new Set();
  if (Array.isArray(books)) {
    for (const id of books.slice(0,reached)) {
      const item = catalog.get(id);
      if (item) credits.add(item.book + ' · ' + item.author);
    }
  }
  return Array.from(credits).join(' / ');
}
