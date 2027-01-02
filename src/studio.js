// A studio run is local to this page. Only named drill settings may be remembered.
const studio = $('studio');
const pairWords = {
  th:'the path through the thick thorn patch',he:'she held the heavy shell near her cheek',
  in:'thin strings spin in the winter wind',er:'water over the river turns silver',
  an:'an orange lantern hangs near the bank',re:'read the report before the review',
  on:'on monday one long song ends at noon',ed:'red leaves covered the faded shed',
  st:'stay still as stars start to rise',ch:'each child chose a chair by the arch',
  qu:'quick questions require quiet thought',sh:'fresh sheets shade the shallow shore',
  ou:'our group found four round stones outside',ea:'each team reached the sea before tea'
};
const pairStats = new Map();
function observePair(word, pos, wrong) {
  if ((state.run&&!['target','check'].includes(state.run.kind))||prefs.mode==='focus'||pos>=word.target.length) return;
  if(state.groups?.[word.group]?.repeated)return;
  const token=word.target[pos];
  const pair=pos?word.target.slice(pos-1,pos+1).toLowerCase():'';
  const special=/[A-Z]/.test(token)?'caps':/[.,!?;:']/.test(token)?'marks':null;
  const known=Object.hasOwn(pairWords,pair);
  if(!known&&!special)return;
  const seen=word.observed??=new Set();
  if(seen.has(pos))return;
  seen.add(pos);
  const tally=state.patterns??={};
  for(const name of [special,known?pair:null]){
    if(!name)continue;
    const counts=tally[name]??=[0,0];
    counts[0]++;
    if(wrong)counts[1]++;
  }
  if(!known||state.run)return;
  const entry=pairStats.get(pair) || {tries:0,errors:0};
  entry.tries++;
  if(wrong)entry.errors++;
  pairStats.set(pair,entry);
}
function recommendedPair() {
  const score = p => p[1].errors/(p[1].tries+4);
  return [...pairStats].filter(([,p])=>p.tries>=12 && p.errors>=3)
    .sort((a,b)=>score(b)-score(a))[0]?.[0];
}
const recipes = [
  {name:'Exam answers',topic:0,parts:['digits','marks','caps']},
  {name:'Work email',topic:1,parts:['marks','caps']},
  {name:'Code symbols',topic:2,parts:['digits','caps','symbols']},
  {name:'Weak pairs',topic:3,parts:['pairs']}
];
const examples=[
  ['Explain why ice floats on water. Compare the density of water and ice.','Describe how light passes through a glass prism. Name the colours you see.','Which forces act on a satellite? Draw the orbit and label the centre.'],
  ['Hi Sam, thanks for your notes. Could you send the final draft by Friday?','Hello Maya, the review is complete. Please share the next steps with Lee.','Dear Alex, can we move our call to Tuesday? I will send an invite.'],
  ['Check the index before reading the array. Return early if the list is empty.','Run the test after each change. Save the output in a new file.','Read a line from the file. Count each word and print the total.'],
  ['Read the line at a steady pace.','Keep a light touch on the keys.','Slow down for the tricky parts.']
];
const symbols=[
  'let f = x => x + y;','if (x < y && y > z) { x++; }',
  'a[i] = (b | c) ^ ~d;','fn("ok"); v = x / y % n;',"a = {'k': v}; x != y && !z;",
  'p = x * y - z; # @ $ _ ? '+String.fromCharCode(96,92)
];
const parts = ['digits','marks','caps','pairs','symbols'];
const safeRecipe = r => r && typeof r.name==='string' && /^[a-zA-Z0-9 _-]{1,32}$/.test(r.name) &&
  Number.isInteger(r.topic) && r.topic>=0 && r.topic<examples.length &&
  Array.isArray(r.parts) && r.parts.length<=parts.length && r.parts.every(p=>parts.includes(p)) &&
  (r.pair==='auto' || Object.hasOwn(pairWords,r.pair));
prefs.recipes = Array.isArray(saved.recipes) ? saved.recipes.filter(safeRecipe).slice(0,12) : [];
function composeDrill(topic, active, pair, seed) {
  const digit=String(10+(seed*7)%89), line=examples[topic][seed%3];
  const sections=[line];
  if(active.has('digits'))sections.push([
    'Use '+digit+' grams for sample '+(seed%9+1)+'.',
    'Please confirm order '+digit+'08 by '+(seed%8+1)+' pm.',
    'Run '+digit+' tests on port 8080.', 'Repeat '+digit+' times.'
  ][topic]);
  if(active.has('pairs')){
    const keys=Object.keys(pairWords), target=pair || keys[seed%keys.length];
    sections.push(pairWords[target]+'.', pairWords[target].split(' ').filter(w=>w.includes(target)).join(' ')+'.');
  }
  let lineText=sections.join(' ');
  if(!active.has('marks'))lineText=lineText.replace(/[.,?]/g,'');
  if(!active.has('caps'))lineText=lineText.toLowerCase();
  if(active.has('symbols'))lineText+=' '+[0,1,2].map(n=>symbols[(n+seed)%symbols.length]).join(' ');
  return lineText;
}
const byteCap=100*1024;
function prepareText(raw) {
  if(raw.length>byteCap || new TextEncoder().encode(raw).length>byteCap)throw Error('Choose a shorter passage. The limit is 100 KiB.');
  if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(raw))throw Error('Binary data or control characters detected. Use a plain UTF-8 text file.');
  const mapped=raw.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/\u00a0/g,' ');
  const plain=mapped.replace(/[ \t\n\r]+/g,' ').trim();
  if(!plain)return {line:'',note:'Paste a passage or open a plain text file.'};
  const bad=[...new Set(plain.match(/[^\x20-\x7e]/gu))];
  if(bad.length)throw Error('Unsupported characters include '+bad.slice(0,6).map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')).join(', ')+'. Edit the original text to continue.');
  const line=plain.replace(/[^ ]{13,}/g,token=>token.match(/.{1,12}/g).join(' '));
  const changes=[];
  if(mapped!==raw)changes.push('typographic punctuation or nonbreaking spaces simplified');
  if(mapped!==plain)changes.push('whitespace trimmed or collapsed');
  if(line!==plain)changes.push('long tokens split every 12 characters for narrow screens');
  return {line,note:changes.length?'Preview changes — '+changes.join(', ')+'.':'No changes to your text.'};
}
function updateGoals(score,ms) {
  const run=state.run;
  if(!run || (!run.pace && !run.accuracy))return;
  if(run.pace){
    const diff=state.correct-Math.floor(ms*run.pace/12000);
    text('pace-label',run.pace+' wpm · '+(diff?Math.abs(diff)+' char'+(Math.abs(diff)===1?'':'s')+(diff>0?' ahead':' behind'):'on pace'));
    $('pace-dot').style.left=Math.max(0,Math.min(100,50+diff*2.5))+'%';
  }
  if(run.accuracy){
    text('accuracy-goal',score+'% / '+run.accuracy+'% goal');
    $('accuracy-goal').dataset.behind=String(score<run.accuracy);
  }
}
function runDisplay(run) {
  $('run-info').hidden=$('run-exit').hidden=!run;
  $('goals').hidden=!run?.pace&&!run?.accuracy;
  $('pace-meter').hidden=!run?.pace;
  $('accuracy-goal').hidden=!run?.accuracy;
  text('run-info',run?run.label+' · practice only':'');
  text('run-exit',run?.kind==='custom'?'End & clear':'End practice');
  $('logo').title=run?.kind==='custom'?'End practice and clear text':'Home';
}
function clearPassageContent() {
  clearComposition();
  capture.value='';
  $('lines').replaceChildren();
  $('comparisons').replaceChildren();
  $('more').onclick=null;
  for(const id of ['prompt','announcement','feedback']) text(id,'');
  state.message='';
  state.words=[];state.lines=[];state.groups=[];state.passages=[];state.letters={};
  state.nodes.clear();state.rendered.clear();state.dirtyWords.clear();state.reserved.clear();
}
function initStudio() {
  let pane='mix', active=new Set(), topic=0, seed=0, fileTicket=0, loading=false, problem='';
  const input=$('custom-text'), file=$('custom-file'), sample=$('sample-text');
  const nav=studio.querySelectorAll('[data-pane]'), options=studio.querySelectorAll('[data-part]');
  const select=$('recipes'), pairs=$('pair-select'), paced=$('paced-mode'), pace=$('pace-source');
  const records=()=>recipes.concat(prefs.recipes);
  function populate(index) {
    select.replaceChildren(...records().map((r,i)=>new Option(r.name,i)));
    select.selectedIndex=index;
    $('remove-recipe').hidden=index<recipes.length;
  }
  function loadRecipe() {
    const r=records()[select.selectedIndex];
    topic=r.topic;active=new Set(r.parts);pairs.value=r.pair||'auto';
    $('remove-recipe').hidden=select.selectedIndex<recipes.length;
    $('naming').hidden=true;
    refresh();
  }
  function cleanInput() {
    fileTicket++;loading=false;problem='';
    input.value=file.value='';sample.textContent='';
    text('sample-count','');text('sample-note','');
  }
  function target() {
    if(pace.value==='manual')return $('pace-value').valueAsNumber;
    if(pace.value==='best')return storage.read('bests')[paced.value]||0;
    return 0;
  }
  function validate() {
    const speed=target();
    $('pace-manual').hidden=pace.value!=='manual';
    const issue=pace.value==='manual' && (!Number.isInteger(speed)||speed<1||speed>500)?'Choose a whole speed from 1 to 500 wpm.':
      pace.value==='best'&&!speed?'Finish a standard test in this mode to establish a best.':
      pane==='paced' && !speed && !$('goal-value').value?'Choose a pace or accuracy target.':'';
    text('studio-error',issue);
    $('studio-start').disabled=!!issue || (pane!=='paced'&&!sample.textContent);
  }
  function refresh() {
    let line='',note='',invalid=false;
    if(pane==='custom'){
      try{
        if(problem)throw Error(problem);
        if(loading)note='Reading text…';
        else ({line,note}=prepareText(input.value));
      }catch(e){note=e.message;invalid=true}
    } else if(pane==='mix'){
      for(const b of options)alt(b,active.has(b.dataset.part));
      $('pair-box').hidden=!active.has('pairs');
      const auto=pairs.value==='auto',pair=auto?recommendedPair():pairs.value;
      const stat=pairStats.get(pair);
      text('pair-note',!auto?'Selected pair · '+pair:pair?'This session · '+pair+' · '+stat.errors+' misses in '+stat.tries+' attempts':'No clear weak pair yet. Shuffle to rotate through common pairs.');
      line=composeDrill(topic,active,pair,seed);
    }
    sample.textContent=line;
    text('sample-count',line?(line.includes(' ')?line.split(' ').length+' words':'1 word'):'');
    text('sample-note',note);$('sample-note').dataset.invalid=String(invalid);
    validate();
  }
  function change(next) {
    if(pane==='custom'&&next!==pane)cleanInput();
    pane=next;
    for(const b of nav){alt(b,b.dataset.pane===pane);$(b.dataset.pane+'-pane').hidden=b.dataset.pane!==pane}
    $('sample-area').hidden=pane==='paced';$('shuffle-drill').hidden=pane!=='mix';
    const best=storage.read('bests')[paced.value];
    pace.options[2].hidden=pane!=='paced';
    pace.options[2].disabled=pane!=='paced'||!best;
    pace.options[2].textContent=best?'Best · '+best+' wpm':'No best yet';
    if(pace.value==='best'&&pace.options[2].disabled)pace.value='off';
    if(pane==='paced'&&pace.value==='off'&&!$('goal-value').value)pace.value='manual';
    text('studio-start',pane==='mix'?'Start drill ↵':pane==='custom'?'Use preview ↵':'Start test ↵');
    refresh();
  }
  for(const b of nav)b.onclick=()=>change(b.dataset.pane);
  for(const b of options)b.onclick=()=>{
    const part=b.dataset.part;
    if(active.has(part))active.delete(part);else active.add(part);
    refresh();
  };
  populate(0);
  select.onchange=loadRecipe;
  $('save-recipe').onclick=()=>{
    $('naming').hidden=false;
    text('recipe-help',rememberPractice()?'Saved on this device. Only the name, drills and pair selection are saved.':'This preset lasts until you reload or close Tilde.');
    $('recipe-name').focus();
  };
  $('cancel-recipe').onclick=()=>{$('naming').hidden=true;$('save-recipe').focus()};
  $('confirm-recipe').onclick=()=>{
    const name=$('recipe-name').value.trim(),r={name,topic,parts:[...active],pair:pairs.value};
    if(!safeRecipe(r))return text('recipe-help','Use 1–32 letters, numbers, spaces, underscores or hyphens.');
    if(records().some(item=>item.name.toLowerCase()===name.toLowerCase()))return text('recipe-help','Choose a different preset name.');
    if(prefs.recipes.length>=12)return text('recipe-help','Remove a saved preset to make room.');
    prefs.recipes.push(r);save();populate(records().length-1);loadRecipe();select.focus();
    $('recipe-name').value='';
  };
  $('remove-recipe').onclick=()=>{
    if(select.selectedIndex<recipes.length)return;
    prefs.recipes.splice(select.selectedIndex-recipes.length,1);save();populate(0);loadRecipe();select.focus();
  };
  $('shuffle-drill').onclick=()=>{seed++;refresh()};
  pairs.add(new Option('Automatic','auto'));
  for(const key of Object.keys(pairWords))pairs.add(new Option(key,key));
  pairs.onchange=refresh;
  for(const t of times)paced.add(new Option(t+' seconds','time-'+t));
  for(const n of counts)paced.add(new Option(n+' words','words-'+n));
  for(const m of ['quote','zen'])paced.add(new Option(m,m));
  for(let i=100;i>=1;i--)$('goal-value').add(new Option(i+'%',i));
  paced.onchange=()=>change('paced');
  pace.onchange=$('pace-value').oninput=$('goal-value').onchange=validate;
  studio.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||e.isComposing||e.repeat)return;
    if(e.target===$('recipe-name')){e.preventDefault();$('confirm-recipe').click()}
    else if(e.ctrlKey || e.metaKey){e.preventDefault();$('studio-start').click()}
  });
  input.oninput=()=>{fileTicket++;loading=false;problem='';refresh()};
  input.onpaste=e=>{
    const pasted=e.clipboardData?.getData('text/plain');
    if(!pasted)return;
    e.preventDefault();
    const proposed=input.value.slice(0,input.selectionStart)+pasted+input.value.slice(input.selectionEnd);
    if(proposed.length>byteCap||new TextEncoder().encode(proposed).length>byteCap){
      cleanInput();problem='Paste exceeds the 100 KiB limit. Choose a shorter passage.';refresh();return;
    }
    input.setRangeText(pasted,input.selectionStart,input.selectionEnd,'end');input.oninput();
  };
  input.ondrop=e=>e.preventDefault();
  $('clear-text').onclick=()=>{cleanInput();refresh();input.focus()};
  $('pick-file').onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files[0];if(!f)return;
    cleanInput();
    const id=fileTicket;
    loading=true;refresh();
    try{
      if(!/\.txt$/i.test(f.name))throw Error('Choose a plain .txt file.');
      if(f.size>byteCap)throw Error('File exceeds the 100 KiB limit.');
      const bytes=await f.arrayBuffer();
      if(id!==fileTicket||!studio.open)return;
      let raw;
      try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
      catch{throw Error('This file is not valid UTF-8 text.')}
      if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(raw))throw Error('Binary data or control characters detected.');
      input.value=raw;
    }catch(e){if(id===fileTicket)problem=e instanceof DOMException?'Unable to read this file.':e.message}
    finally{if(id===fileTicket){loading=false;refresh()}}
  };
  function openStudio(e) {
    stopDownloads();dismissPicker();cleanInput();
    paced.value=modeKey();if(!paced.value)paced.value='time-60';
    $('studio-warning').hidden=state?.phase!=='paused';
    $('naming').hidden=true;
    change(pane);modalOrigin(studio,e.currentTarget);studio.showModal();
    studio.scrollTop=studio.querySelector('.studio-body').scrollTop=0;
  }
  $('studio-open').onclick=openStudio;
  $('studio-close').onclick=()=>{cleanInput();studio.close()};
  studio.addEventListener('cancel',cleanInput);
  studio.addEventListener('close',()=>{
    cleanInput();$('recipe-name').value='';
    if(!state?.run)scheduleChapter(500);
    if(onHome())$('studio-open').focus({preventScroll:true});
  });
  $('studio-start').onclick=()=>{
    if(!studio.open)return;
    validate();if($('studio-start').disabled)return;
    const run={kind:pane,label:pane==='custom'?'Custom text':pane==='mix'?records()[select.selectedIndex].name:'Paced test',
      pace:target(),accuracy:Number($('goal-value').value)};
    let source=null;
    if(pane==='paced'){
      const [mode,n]=paced.value.split('-');
      prefs.mode=mode;
      if(mode==='words')prefs.count=+n;
      if(mode==='time')prefs.time=+n;
      save();
    }else{
      prefs.mode='exercise';
      // Limit each layout batch even for the largest supported passage.
      const words=sample.textContent.split(' ');source=[];
      for(let i=0;i<words.length;i+=64)source.push(words.slice(i,i+64).join(' '));
    }
    cleanInput();studio.close();
    $('welcome').hidden=$('settings-start').hidden=true;$('page').hidden=false;
    reset({source,run});returnToTest(true);
  };
  $('run-exit').onclick=()=>$('logo').click();
  addEventListener('pagehide',()=>{
    cleanInput();if(studio.open)studio.close();
    if(state?.run?.kind==='custom'){
      stopClock();clearTimeout(idleTimer);releaseAll();clearPassageContent();
      state=null;prefs.mode=normalMode;
      $('page').hidden=true;$('welcome').hidden=$('settings-start').hidden=false;
      updatePreset();
    }
  });
  addEventListener('pageshow',()=>{if(!studio.open)cleanInput()});
  loadRecipe();
}

