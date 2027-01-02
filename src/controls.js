const motionAllowed = () => prefs.motion && !reduced.matches;
const onHome = () => !$('welcome').hidden;
const darkTheme = name => ['charcoal','midnight','mulberry','ink'].includes(name);
let themeTransition, lastLight = 'paper', lastDark = 'midnight';
function applyTheme(name) {
  prefs.theme = root.dataset.theme = name;
  if (darkTheme(name)) lastDark = name; else lastLight = name;
  const quick = $('quick-theme');
  quick.title = darkTheme(name) ? 'Use light theme' : 'Use dark theme';
  quick.setAttribute('aria-label',quick.title);
  quick.querySelector('path').setAttribute('d', darkTheme(name) ?
    'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' :
    'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z');
  text('theme-name', palettes[name][0]);
  for (const swatch of document.querySelectorAll('.swatch')) alt(swatch, swatch.dataset.theme === name);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).backgroundColor;
  /* WINDOW THEME */
}
function setTheme(name, origin) {
  themeTransition?.skipTransition();
  const wipe = darkTheme(name) !== darkTheme(prefs.theme);
  const update = () => { applyTheme(name); save(); };
  if (!motionAllowed() || !document.startViewTransition || state?.phase === 'running') return update();
  const box = origin.getBoundingClientRect();
  root.style.setProperty('--from-x', box.left + box.width/2 + 'px');
  root.style.setProperty('--from-y', box.top + box.height/2 + 'px');
  root.classList.toggle('wipe',wipe);
  themeTransition = document.startViewTransition(update);
}
function initThemes() {
  for (const group of [$('themes'), $('palette')]) {
    for (const name of ['paper','blue','rose','charcoal','midnight','mulberry','ink']) {
      const [label,color] = palettes[name];
      const swatch = button('', event => {
        setTheme(name,swatch);
        if (event.detail && !settings.open) returnToTest();
      });
      swatch.className = 'swatch';
      swatch.dataset.theme = name;
      swatch.style.setProperty('--color', color);
      swatch.setAttribute('aria-label',label+' theme');
      swatch.title = label;
      const preview=()=>{
        if (!settings.open || group!==$('themes')) return;
        text('theme-name',label);
        $('type-preview').dataset.theme = name;
      };
      const end=()=>{
        text('theme-name',palettes[prefs.theme][0]);
        delete $('type-preview').dataset.theme;
      };
      swatch.onpointerenter = swatch.onfocus = preview;
      swatch.onpointerleave = swatch.onblur = end;
      group.append(swatch);
    }
  }
  $('quick-theme').onclick = e => setTheme(darkTheme(prefs.theme) ? lastLight : lastDark, e.currentTarget);
  applyTheme(prefs.theme);
}
function appearance() {
  root.dataset.motion = motionAllowed() ? 'on' : 'off';
  root.dataset.size = prefs.size;
  root.dataset.space = prefs.space;
  root.dataset.caret = prefs.caret;
  root.dataset.stats = prefs.stats ? 'on' : 'off';
  root.dataset.focus = prefs.focus ? 'on' : 'off';
  alt($('focus-view'),prefs.focus);
  for (const key of ['motion','stats','focus']) $('toggle-'+key).setAttribute('aria-checked',
    key==='motion' ? motionAllowed() : prefs[key]);
  $('toggle-motion').disabled = reduced.matches;
  $('toggle-motion').title = reduced.matches ? 'Reduced motion is enabled on this device' : '';
  if (!motionAllowed()) {
    themeTransition?.skipTransition();
    for (const animation of document.getAnimations()) animation.cancel();
  }
}
function updatePreset() {
  text('preset-label',modeLabel());
  for (const b of $('quick-modes').querySelectorAll('button')) alt(b,b.dataset.key===modeKey());
  const paused=state?.phase==='paused';
  $('start-practice').firstChild.nodeValue = paused ? 'Resume practice' : 'Start practicing';
  $('preset').disabled = paused;
  $('preset').title = paused ? 'Resume or change mode in Settings' : 'Choose practice mode';
}
function dismissPicker() {
  $('quick-modes').hidden = true;
  $('preset').setAttribute('aria-expanded','false');
}
function modalOrigin(panel,trigger) {
  const b=trigger.getBoundingClientRect();
  panel.style.setProperty('--ox',b.left+b.width/2<innerWidth/2?'12%':'88%');
  panel.style.setProperty('--oy',b.top<innerHeight/2?'0%':'100%');
}
function recentLesson() {
  const recent=$('recent-result');
  recent.hidden=true;
  if (!rememberPractice()) return;
  const load=async()=>{
    if(!onHome() || !rememberPractice())return;
    const row=await latestSummary();
    if(!row || !onHome() || !rememberPractice())return;
    recent.textContent='Last test  ·  '+row.wpm+' wpm  ·  '+row.accuracy+'% accuracy';
    recent.hidden=false;
  };
  if (window.requestIdleCallback) requestIdleCallback(load); else setTimeout(load,30);
}
function initDisplay() {
  appearance();
  reduced.addEventListener('change',appearance);
  for (const [id,key] of [['type-size','size'],['line-space','space'],['caret-style','caret']]) {
    const field=$(id);
    field.value=prefs[key];
    field.onchange=()=>{prefs[key]=field.value;appearance();save();if(!onHome())measure();};
  }
  for (const key of ['stats','motion','focus']) $('toggle-'+key).onclick=()=>{
    prefs[key]=!prefs[key]; appearance();save();
  };
  $('focus-view').onclick=e=>{
    $('toggle-focus').click();
    if(e.detail)returnToTest();
  };
  $('breakdown').ontoggle=()=>{if($('breakdown').open)drawChart(true)};
  $('logo').onclick=()=>{
    pause(); closeCounts();
    $('page').hidden=true;
    $('welcome').hidden=false;
    $('settings-start').hidden=false;
    if (state.run || state.phase==='finished') {
      if(state.run?.kind==='custom')clearPassageContent();
      const wasRun=state.run;
      state=null;
      if(!modes.includes(prefs.mode))prefs.mode=normalMode;
      if(wasRun)scheduleChapter(500);
    }
    updatePreset();recentLesson();
    $('start-practice').focus({preventScroll:true});
  };
  for(const [group,mode,values] of [['quick-times','time',times],['quick-words','words',counts],['quick-other','quote',[0]],['quick-other','zen',[0]]]){
    for (const length of values){
      const option=button(length ? length+(mode==='time'?'s':'') : mode,()=>{
        selectMode(mode,length);
        updatePreset();dismissPicker();$('start-practice').focus();
      });
      option.dataset.key=length?mode+'-'+length:mode;
      $(group).append(option);
    }
  }
  $('preset').onclick=()=>{
    if(!$('quick-modes').hidden)return dismissPicker();
    $('quick-modes').hidden=false;
    $('preset').setAttribute('aria-expanded','true');
    $('quick-modes').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  };
  for(const type of ['focusin','pointerdown'])document.addEventListener(type,e=>{
    if (!$('quick-modes').hidden && !e.target.closest('#preset,#quick-modes')) dismissPicker();
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('quick-modes').hidden){dismissPicker();$('preset').focus()}
  });
  $('recent-result').onclick=$('home-progress').onclick=e=>openHistory(e);
  updatePreset();recentLesson();
  // Only act on explicit control changes. No animation loop while typing.
  document.addEventListener('click',e=>{
    const toggle=e.target.closest('.switches [role=switch]');
    if(toggle)animate(toggle.querySelector('span'),[{scale:'1'},{scale:'1.09 .86',offset:.34},{scale:'.97 1.04',offset:.75},{scale:'1'}],{duration:245});
  });
}
function selectMode(mode, length, event) {
  const old = modeKey();
  const oldTab = $('modes').querySelector('[aria-pressed=true]');
  const before = oldTab && !settings.open && !onHome() && motionAllowed() ? oldTab.getBoundingClientRect() : null;
  prefs.mode = mode;
  if (mode === 'time' && length) prefs.time = length;
  if (mode === 'words' && length) prefs.count = length;
  if (old !== modeKey() || state?.run) {
    save();
    if (onHome()) { state=null; syncControls(); updatePreset(); }
    else reset();
    if (before) {
      const next = $('modes').querySelector('[aria-pressed=true]');
      if (next) {
        const after = next.getBoundingClientRect();
        if(after.width && before.width) animate(next,[
          {transform:'translateX('+(before.left-after.left)+'px) scaleX('+before.width/after.width+')',transformOrigin:'left'},
          {transform:'none',transformOrigin:'left'}
        ],{duration:210,pseudoElement:'::before'});
      }
    }
  } else closeCounts();
  if (settings.open) return;
  if (event?.detail || event?.currentTarget?.parentElement === $('counts')) returnToTest();
}
function syncControls() {
  const mode = prefs.mode;
  for (const b of document.querySelectorAll('[data-time]')) alt(b, mode === 'time' && prefs.time === +b.dataset.time);
  for (const b of document.querySelectorAll('[data-mode]')) alt(b, mode === b.dataset.mode);
  for (const name of ['words', 'zen', 'quote']) alt($(name), mode === name);
  text('words', mode === 'words' ? prefs.count + ' words' : 'words');
  for (const b of $('counts').children) alt(b, mode === 'words' && prefs.count === +b.dataset.length);
  const all = mode === 'time' ? times : mode === 'words' ? counts : [];
  $('lengths').hidden = !all.length;
  $('details').hidden = !!all.length;
  if (all.length) {
    $('lengths').setAttribute('aria-label', mode === 'time' ? 'Seconds' : 'Number of words');
    if ($('lengths').dataset.mode !== mode) {
      $('lengths').dataset.mode = mode;
      $('lengths').replaceChildren();
      all.forEach(n => {
        const b = button(n + (mode === 'time' ? 's' : ''), () => selectMode(mode, n));
        b.dataset.length = n;
        $('lengths').append(b);
      });
    }
    for (const b of $('lengths').children) alt(b, +b.dataset.length === (mode === 'time' ? prefs.time : prefs.count));
  } else text('details', mode === 'focus' ? 'Targeted practice. Restart to return to your usual mode.' : mode === 'quote' ? 'Type a short quote with capitals and punctuation.' : 'Press Enter to finish. Best scores require 15 seconds.');
  for (const name of ['keyboard','sound']) $('toggle-' + name).setAttribute('aria-checked', prefs[name]);
  $('keyboard').hidden = !prefs.keyboard;

  $('note').hidden = !state || (state.phase !== 'running' && state.phase !== 'paused');
}
function closeCounts() {
  $('counts').hidden = true;
  $('words').setAttribute('aria-expanded', 'false');
}
function openCounts(event) {
  pause();
  if (state.phase === 'finished') return;
  $('counts').hidden = false;
  $('words').setAttribute('aria-expanded', 'true');
  if (event.detail) { $('words').blur(); return; }
  $('counts').querySelector('[data-length="' + prefs.count + '"]').focus({preventScroll:true});
}
// The first lesson is created only after the welcome screen is dismissed.
function startPractice() {
  if (!onHome()) return;
  dismissPicker();
  $('welcome').hidden = true;
  $('settings-start').hidden = true;
  $('page').hidden = false;
  if (!state) reset({opening:true}); else measure();
  returnToTest();
  animate($('page'), [{opacity:0}, {opacity:1}], {duration:260});
}
let settingsByPointer = false;
function openSettings(event) {
  settingsByPointer = !!event?.detail;
  closeCounts();
  pause();
  capture.blur();
  syncControls();
  settings.returnValue = '';
  modalOrigin(settings,event.currentTarget);
  settings.showModal();
  settings.scrollTop = 0;
}
function returnToTest(force = false) {
  if (!state || onHome() || settings.open) return;
  if (state.phase === 'finished') {
    $('new-test').focus({preventScroll:true});
  } else if (force || !matchMedia('(pointer: coarse)').matches) {
    capture.focus({preventScroll:true});
  } else {
    document.activeElement?.blur();
  }
}
function initControls() {
  $('start-practice').onclick = startPractice;
  $('tune-settings').onclick = openSettings;
  $('settings-start').onclick = () => settings.close('start');
  for (const b of document.querySelectorAll('[data-time]')) b.onclick = e => selectMode('time', +b.dataset.time, e);
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => {
    if (b.dataset.mode !== prefs.mode) selectMode(b.dataset.mode);
  };
  for (const count of counts) {
    const b = button(count, e => selectMode('words', count, e));
    b.setAttribute('aria-label', count + ' words');
    b.dataset.length = count;
    $('counts').append(b);
  }
  $('words').onclick = e => {
    if ($('counts').hidden) openCounts(e);
    else { closeCounts(); if (e.detail) returnToTest(); }
  };
  $('zen').onclick = e => selectMode('zen', null, e);
  $('quote').onclick = e => selectMode('quote', null, e);
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.chooser')) closeCounts();
  });
  document.addEventListener('focusin', e => {
    if (!e.target.closest('.chooser')) closeCounts();
  });
  $('settings-open').onclick = openSettings;
  $('settings-close').onclick = () => settings.close();
  settings.addEventListener('click', e => { if (e.target === settings) settings.close(); });
  settings.addEventListener('close', () => {
    if (onHome()) {
      updatePreset();
      if (settings.returnValue === 'start') startPractice();
      else if (settingsByPointer) $('tune-settings').blur();
      else $('tune-settings').focus({preventScroll:true});
      return;
    }
    if (settingsByPointer) returnToTest();
    else $('settings-open').focus({preventScroll:true});
  });
  for (const name of ['keyboard','sound']) {
    $('toggle-' + name).onclick = () => {
      prefs[name] = !prefs[name];
      save();
      syncControls();
      if (name === 'sound' && prefs.sound) playSound('key', 'a');
    };
  }
  for (const id of ['restart','new-test','retry']) {
    $(id).onclick = () => {
      if(id==='new-test' && state.run && !['retry','target','check'].includes(state.run.kind)){
        $('logo').click();$('studio-open').click();return;
      }
      reset({repeat:id === 'retry'}); returnToTest();
    };
  }
  $('finish').onclick = () => prefs.mode === 'zen' ? finish() : submitLast();
  surface.addEventListener('click', () => capture.focus({preventScroll:true}));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  let resizeFrame;
  const refresh = () => {
    if(onHome())return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => state?.phase === 'finished' ? drawChart() : measure());
  };
  new ResizeObserver(() => { if (!$('test').hidden) refresh(); }).observe(surface);
  window.addEventListener('resize', refresh);
  document.fonts.ready.then(refresh);
}

// Synthesize quiet mechanical taps and a short closing interval. No audio files or requests.
let audio, noise;
function playSound(kind, key) {
  if (!prefs.sound) return;
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .052), audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const when = audio.currentTime;
    const tone = (hz, peak, start, duration) => {
      const src = audio.createOscillator(), volume = audio.createGain();
      src.frequency.value = hz;
      volume.gain.setValueAtTime(.0001, start);
      volume.gain.exponentialRampToValueAtTime(peak, start + .005);
      volume.gain.exponentialRampToValueAtTime(.0001, start + duration);
      src.connect(volume).connect(audio.destination);
      src.start(start); src.stop(start + duration + .01);
    };
    if (kind === 'finish') {
      tone(440,.055,when,.27); tone(659.25,.045,when + .105,.39);
    } else {
      const src = audio.createBufferSource(), filter = audio.createBiquadFilter(), volume = audio.createGain();
      src.buffer = noise;
      filter.type = 'bandpass'; filter.Q.value = 1.05;
      const low = key === ' ' || key === 'Backspace';
      filter.frequency.value = (low ? 520 : 1050) + Math.random() * 180;
      volume.gain.setValueAtTime(.115, when);
      volume.gain.exponentialRampToValueAtTime(.0001, when + .043);
      src.connect(filter).connect(volume).connect(audio.destination);
      src.start(when);
      if (kind === 'error') tone(144,.055,when,.115);
      else tone(low ? 200 : 308,.023,when,.038);
    }
  } catch { /* Audio support is optional. */ }
}
