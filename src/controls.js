// Registered color properties interpolate the entire palette, including keycap gradients.
function initThemes() {
  if (window.CSS && CSS.registerProperty) {
    const colors = ['paper','ink','muted','upcoming','accent','chosen','error','tint','rail','line','tray','cap','rim','edge','base','legend','pressed','shade'];
    for (const name of colors) {
      CSS.registerProperty({ name: '--' + name, syntax: '<color>', inherits: true, initialValue: 'transparent' });
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.style.transition = colors.map(name => '--' + name + ' 360ms ease').join(',');
    }));
  }
  for (const group of [$('themes'), $('palette')]) {
    for (const [name, [label, color]] of Object.entries(palettes)) {
      const swatch = button('', event => {
        setTheme(name);
        if (event.detail && !settings.open) returnToTest();
      });
      swatch.className = 'swatch';
      swatch.dataset.theme = name;
      swatch.style.setProperty('--color', color);
      swatch.setAttribute('aria-label', label + ' theme');
      swatch.title = label;
      group.append(swatch);
    }
  }
  setTheme(prefs.theme);
}
function setTheme(name) {
  prefs.theme = root.dataset.theme = name;
  text('theme-name', palettes[name][0]);
  for (const swatch of document.querySelectorAll('.swatch')) alt(swatch, swatch.dataset.theme === name);
  const meta = document.querySelector('meta[name=theme-color]');
  const syncChrome = () => { meta.content = getComputedStyle(root).backgroundColor; };
  syncChrome();
  root.ontransitionend = e => { if (e.propertyName === '--paper') syncChrome(); };
  save();
}
function selectMode(mode, length, event) {
  const old = modeKey();
  prefs.mode = mode;
  if (mode === 'time' && length) prefs.time = length;
  if (mode === 'words' && length) prefs.count = length;
  if (old !== modeKey()) {
    save();
    if (state) reset();
    else syncControls();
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
  if (state) return;
  $('welcome').hidden = true;
  $('settings-start').hidden = true;
  $('page').hidden = false;
  reset({opening:true});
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
  settings.showModal();
  settings.scrollTop = 0;
}
function returnToTest(force = false) {
  if (!state || settings.open) return;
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
    if (!state) {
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
  for (const id of ['logo','restart','new-test','retry']) {
    $(id).onclick = () => { reset({repeat:id === 'retry'}); returnToTest(); };
  }
  $('finish').onclick = () => prefs.mode === 'zen' ? finish() : submitLast();
  surface.addEventListener('click', () => capture.focus({preventScroll:true}));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  let resizeFrame;
  const refresh = () => {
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
