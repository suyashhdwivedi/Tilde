// Store counts for expected letters only. Edits do not erase past attempts.
function recordLetter(expected, wrong) {
  if (!expected || !/^[a-z]$/i.test(expected)) return;
  const counts = state.letters[expected.toLowerCase()] ??= [0,0];
  counts[0]++;
  if (wrong) counts[1]++;
}
function priorities(letters) {
  // Damp the influence of single observations on the ranking.
  const weight = k => letters[k][1] / (letters[k][0]+4);
  return Object.keys(letters).filter(k=>letters[k][1])
    .sort((a,b)=>weight(b)-weight(a) || letters[b][1]-letters[a][1]).slice(0,3);
}
const drills = [
  'june packed a jar of jam and a jug of juice for the journey',
  'a quick question broke the quiet as we queued for the ferry',
  'the fox explored an empty box beside the exit to the exhibition',
  'a lazy breeze blew the scent of pizza across the busy plaza',
  'five visitors gathered on the veranda to watch the river curve through the valley',
  'the black kitten knocked a stack of books off the kitchen shelf',
  'we watched the yellow leaves swirl in the wind on our way home',
  'bright red berries grew beside the narrow bridge across the brook',
  'the drummer tapped a gentle rhythm as the dancers stepped onto the stage',
  'a small green frog leapt from the grass into the cool garden pond',
  'morning mist filled the empty market as the merchants opened their stalls',
  'the children chased each other through the cherry trees on the hill',
  'a pair of purple finches perched on a fence beside the pumpkin patch',
  'the baker carefully folded fresh flour into a bowl of soft butter',
  'every friday we fly a yellow kite high above the sandy bay'
];
function focusedText(keys, previous) {
  const pool = [...drills,...passages].filter(line=>line!==previous);
  const selected = [];
  for (const key of keys) {
    if (selected.some(line=>line.includes(key))) continue;
    const score = line => (line.split(key).length-1) + keys.filter(k=>line.includes(k)).length;
    const ranked = pool.filter(line=>line.includes(key)).sort((a,b)=>score(b)-score(a));
    selected.push(ranked[Math.floor(Math.random()*Math.min(2,ranked.length))] || drills.find(line=>line.includes(key)));
  }
  return selected.join(' ');
}
function part(parent, tag, name, value='') {
  const el=document.createElement(tag);
  el.className=name;
  el.textContent=value;
  parent.append(el);
  return el;
}
function renderCoach(box, letters, history=false) {
  box.replaceChildren();
  if(!history)renderPatterns(box);
  const guided=!!box.querySelector('.pattern-block');
  const keys=priorities(letters);
  const head=part(box,'div','coach-head');
  const copy=part(head,'div','');
  part(copy,'strong','',history||guided?'letter accuracy':'typing coach');
  const line=keys.length ? (guided?'Missed letters · ':'Focus on ')+keys.map(k=>k.toUpperCase()).join(' · ') :
    Object.keys(letters).length ? 'Every attempted letter matched.' : 'No letter data yet. Complete a new lesson to see your map.';
  part(copy,'p','',line);
  if (!history && keys.length) {
    const practiceKeys=button('practice '+keys.join(' ')+' →',()=>{
      const source=[focusedText(keys,state.passages[0])];
      prefs.mode='focus';
      reset({source});
      returnToTest(true);
    });
    practiceKeys.className='pill target-keys';
    if(guided){
      const options=part(head,'details','letter-tools');
      part(options,'summary','','Letter drills');
      options.append(practiceKeys);
    }else head.append(practiceKeys);
  }
  if (!Object.keys(letters).length) return;
  const heat=part(box,'div','heat');
  const caption=part(box,'p','heat-info','Underlined letters had misses. Select a key for details.');
  caption.setAttribute('aria-live','polite');
  for (const row of ['qwertyuiop','asdfghjkl','zxcvbnm']) {
    const strip=part(heat,'div','heat-row');
    for (const k of row) {
      const [n,miss]=letters[k] || [0,0];
      const label=k.toUpperCase()+' · '+(n ? (n-miss)+' of '+n+' correct · '+Math.round(100*(n-miss)/n)+'% accuracy' : 'no attempts');
      const inspect=()=>{caption.textContent=label};
      const cap=button(k,inspect);
      cap.onfocus=cap.onmouseenter=inspect;
      cap.setAttribute('aria-label',label);
      cap.className=!n?'untested':miss?'miss':'matched';
      if (miss) cap.style.setProperty('--heat',Math.round(22+66*miss/n)+'%');
      strip.append(cap);
    }
  }
}
function localDay(date) {
  const d=new Date(date);
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
}
function renderProgress(rows) {
  const letters={}, days=new Map(), today=localDay(Date.now());
  for (const row of rows) {
    const day=localDay(row.date);
    days.set(day,(days.get(day)||0)+1);
    for (const [key,pair] of Object.entries(row.letters||{})) {
      if (!/^[a-z]$/.test(key) || !Array.isArray(pair)) continue;
      const [n,m]=pair;
      if (!Number.isSafeInteger(n)||!Number.isSafeInteger(m)||m<0||n<m) continue;
      const total=letters[key] ??= [0,0];
      total[0]+=n;
      total[1]+=m;
    }
  }
  const box=$('activity');
  box.replaceChildren();
  let streak=0;
  const end=days.has(today)?today:today-1;
  while (days.has(end-streak)) streak++;
  const heading=part(box,'div','coach-head');
  part(heading,'strong','','practice days');
  part(heading,'span','',streak+' day streak');
  const grid=part(box,'div','calendar');
  const caption=part(box,'p','heat-info','Last 12 weeks · '+(days.get(today)||0)+' completed today');
  caption.setAttribute('aria-live','polite');
  const fmt=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',weekday:'short',timeZone:'UTC'});
  const monday=today-(new Date().getDay()+6)%7;
  for (let day=monday-77;day<=today;day++) {
    const n=days.get(day)||0;
    const label=fmt.format(day*86400000)+' · '+n+(n===1?' lesson':' lessons');
    const cell=button('',()=>{caption.textContent=label});
    cell.onmouseenter=cell.onfocus=cell.onclick;
    cell.setAttribute('aria-label',label);
    cell.tabIndex=day===today?0:-1;
    cell.onkeydown=e=>{
      const delta={ArrowUp:-1,ArrowDown:1,ArrowLeft:-7,ArrowRight:7}[e.key];
      if (!delta) return;
      e.preventDefault();
      const next=grid.children[day-monday+77+delta];
      if(next){cell.tabIndex=-1;next.tabIndex=0;next.focus()}
    };
    cell.style.setProperty('--level',Math.min(100,n?30+18*n:0)+'%');
    if (day===today) cell.className='today';
    grid.append(cell);
  }
  renderCoach($('key-history'),letters,true);
}
