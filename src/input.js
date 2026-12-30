const keys = new Map(), activeKeys = new Map(), pointers = new Map(), heldCodes = new Map();
let shifted = false;
function keyName(key) { return key.length === 1 ? key.toLowerCase() : key; }
function light(key, down, source) {
  const name = keyName(key);
  const node = keys.get(name);
  if (!node) return;
  const held = activeKeys.get(name);
  if (down) held.add(source);
  else held.delete(source);
  node.classList.toggle('pressed', held.size > 0 || (name === 'Shift' && shifted));
}
function releaseAll() {
  shifted = false;
  heldCodes.clear();
  for (const [name, held] of activeKeys) {
    held.clear();
    keys.get(name).classList.remove('pressed');
  }
  for (const item of pointers.values()) clearTimeout(item.timer);
  pointers.clear();
}
function tapKey(key) {
  const id = Symbol();
  light(key, true, id);
  setTimeout(() => light(key, false, id), 82);
}

function setKeyboardLayer(layer) {
  shifted = false;
  light('Shift', false, 'latch');
  if ($('keyboard').dataset.layer === String(layer)) return;
  for (const node of keys.values()) node.hidden = !node.dataset.layers.includes(String(layer));
  $('keyboard').dataset.layer = layer;
}
function virtualInput(key) {
  if (key === 'More') key = '123';
  if (['ABC','123','#+='].includes(key)) {
    setKeyboardLayer(['ABC','123','#+='].indexOf(key));
    return;
  }
  if (key === 'Shift') {
    shifted = !shifted;
    light(key, false, 'latch');
    return;
  }
  if (/^[a-z]$/.test(key) && (shifted || activeKeys.get('Shift').size)) key = key.toUpperCase();
  if (shifted) { shifted = false; light('Shift', false, 'latch'); }
  type(key);
}
function initKeyboard() {
  // Layers share key nodes so a held pointer or Backspace keeps its identity.
  const labels = {'123':'Numbers and punctuation',ABC:'Letters','#+=':'More symbols',More:'Numbers and punctuation',Enter:'Enter', ' ':'Space'};
  const rows = [
    [['0','qwertyuiop'], ['12','1234567890']],
    [['0','asdfghjkl'], ['1','-/:;()$&@'], ['2','[]{}<>^*|']],
    [['0',['Shift', ...'zxcvbnm']], ['1',['#+=', ...'!?"#%+=']], ['2',['More', ...('_~\\' + String.fromCharCode(96))]], ['012',['Backspace']]],
    [['0',['123']], ['12',['ABC']], ['012',[',',' ','.',"'",'Enter']]]
  ];
  for (const row of rows) {
    const group = document.createElement('div');
    group.className = 'key-row';
    for (const [layers,characters] of row) for (const key of characters) {
      const node = document.createElement('button');
      node.type = 'button';
      node.tabIndex = -1;
      node.className = 'key';
      node.dataset.layers = layers;
      node.dataset.key = key;
      node.setAttribute('aria-label', labels[key] || key.toUpperCase());
      if (key === 'Backspace') {
        node.innerHTML = '<svg viewBox="0 0 21 18" aria-hidden="true"><path d="M7 3h12v12H7L1 9zM7 3l12 12M19 3 7 15"/></svg>';
      } else node.textContent = key === 'Enter' ? '↵' : key === 'More' ? '123' : key.toUpperCase();
      group.append(node);
      keys.set(key, node);
      activeKeys.set(key, new Set());
      node.addEventListener('contextmenu', e => e.preventDefault());
      node.addEventListener('pointerdown', e => {
        if (e.button !== 0 || (settings.open || practice.open || account.open || studio.open)) return;
        e.preventDefault();
        node.setPointerCapture(e.pointerId);
        const item = {key};
        pointers.set(e.pointerId, item);
        light(key, true, e.pointerId);
        virtualInput(key);
        if (key === 'Backspace') {
          item.timer = setTimeout(function rewind() {
            if (pointers.get(e.pointerId) !== item) return;
            type(key);
            item.timer = setTimeout(rewind, 56);
          }, 395);
        }
      });
      const release = e => {
        const item = pointers.get(e.pointerId);
        if (!item) return;
        clearTimeout(item.timer);
        light(item.key, false, e.pointerId);
        pointers.delete(e.pointerId);
      };
      for (const event of ['lostpointercapture','pointercancel','pointerup']) node.addEventListener(event, release);
      node.addEventListener('click', e => { if (!e.detail) { if (key !== 'Shift') tapKey(key); virtualInput(key); } });
    }
    $('keyboard').append(group);
  }
  setKeyboardLayer(0);
}
function physicalKey(e) {
  if (e.key === 'Shift' || e.key === 'Backspace' || e.key === ' ') return e.key;
  return /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code?.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key;
}
let composing = false, compositionStart, nativeEdit, committed, commitTimer;
function clearComposition() {
  composing = false;
  compositionStart = nativeEdit = committed = null;
  clearTimeout(commitTimer);
}
document.addEventListener('keydown', e => {
  if ((settings.open || practice.open || account.open || studio.open) || composing || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
  const key = e.key;
  const target = document.activeElement;
  const onControl = target?.matches('button,summary,a[href]');
  if (!state || !$("welcome").hidden) {
    if (key === 'Enter' && !onControl && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      startPractice();
    }
    return;
  }
  if (key === 'Tab') return; // Preserve normal forward and reverse focus order.
  if (key === 'Escape') {
    if (!$('counts').hidden) { closeCounts(); $('words').focus(); }
    else returnToTest(true);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) {
    if ((e.ctrlKey || e.metaKey) && (key === 'Backspace' || key === 'Delete') && state.phase !== 'finished') {
      e.preventDefault();
      light(key, true, e.code || key);
      type(key, true);
    }
    return;
  }
  if (key === 'Enter' && e.shiftKey) {
    e.preventDefault();
    if (!e.repeat) { reset(); returnToTest(); }
    return;
  }
  // A trailing space right after automatic completion belongs to the lesson.
  if (key===' ' && target===$('new-test') && (e.repeat || performance.now()-state.finishedAt<500)) {
    e.preventDefault();
    return;
  }
  if (onControl && (key === ' ' || key === 'Enter')) {
    if (key === 'Enter' && e.repeat) e.preventDefault();
    return;
  }
  if (state.phase === 'finished') {
    if (key === 'Enter' && !e.repeat) { e.preventDefault(); reset(); returnToTest(); }
    return;
  }
  const code = e.code || keyName(key);
  const face = heldCodes.get(code) || physicalKey(e);
  heldCodes.set(code, face);
  light(face, true, code);
  if (lettersOf(key).length !== 1 && !['Backspace','Delete','Enter'].includes(key)) return;
  e.preventDefault();
  if (target !== capture) returnToTest();
  if (key !== 'Enter' || !e.repeat) type(key);
});
document.addEventListener('keyup', e => {
  const code = e.code || keyName(e.key);
  light(heldCodes.get(code) || physicalKey(e), false, code);
  heldCodes.delete(code);
});

function blockedTransfer(e) {
  e.preventDefault();
  feedback('Paste and drop are off for typing tests.');
}
capture.addEventListener('paste', blockedTransfer);
capture.addEventListener('drop', blockedTransfer);
capture.addEventListener('select', moveSelection);
capture.addEventListener('selectionchange', moveSelection);
capture.addEventListener('compositionstart', () => {
  clearComposition();
  composing = true;
  compositionStart = selection();
});
capture.addEventListener('compositionupdate', e => {
  feedback(e.data ? 'composing “' + e.data + '”' : '');
});
capture.addEventListener('compositionend', e => {
  if (!composing || !state) return;
  const range = compositionStart || state.selection;
  composing = false;
  nativeEdit = compositionStart = null;
  if (state.phase === 'finished' || settings.open || practice.open || account.open || studio.open) return syncCapture();
  const data = e.data ?? '';
  if (!data) { syncCapture(); feedback(''); return; }
  closeCounts();
  insertText(data, range);
  // Some input methods emit a final insert event in the same task.
  committed = data;
  commitTimer = setTimeout(() => { committed = null; }, 0);
});
function nativeInput(kind, data, range) {
  if ((settings.open || practice.open || account.open || studio.open) || state.phase === 'finished') return;
  if (/Paste|Drop|Yank/.test(kind)) {
    syncCapture();
    feedback('Paste and drop are off for typing tests.');
    return;
  }
  if (committed && (committed === data || kind === 'insertFromComposition')) return syncCapture();
  closeCounts();
  if (kind === 'insertLineBreak' || kind === 'insertParagraph') return type('Enter');
  if (/^delete(Content|Word|SoftLine|HardLine)(Backward|Forward)$/.test(kind) ||
      ['deleteByCut','deleteByDrag','deleteContent'].includes(kind)) {
    if (kind.endsWith('Backward')) tapKey('Backspace');
    return erase(kind, range);
  }
  if (kind.startsWith('insert') && data) {
    if (data.length === 1) tapKey(data);
    return insertText(data, range);
  }
  syncCapture();
}
capture.addEventListener('beforeinput', e => {
  if (composing || e.isComposing || (settings.open || practice.open || account.open || studio.open) || state.phase === 'finished') return;
  const range = selection();
  if (!e.cancelable) { nativeEdit = { range }; return; }
  e.preventDefault();
  nativeEdit = null;
  nativeInput(e.inputType, e.data, range);
});
capture.addEventListener('input', e => {
  if (composing || e.isComposing || (settings.open || practice.open || account.open || studio.open) || state.phase === 'finished') return;
  let range = nativeEdit?.range || state.selection;
  nativeEdit = null;
  const kind = e.inputType || 'insertText';
  let data = e.data;
  const old = current().typed, value = capture.value;
  // Recover a replacement range for keyboards that mutate the field without
  // a cancelable beforeinput, including autocorrect and multiletter suggestions.
  if (kind.startsWith('insert') && old !== value && (data == null || kind === 'insertReplacementText')) {
    let start = 0, a = old.length, b = value.length;
    while (start < a && start < b && old[start] === value[start]) start++;
    while (a > start && b > start && old[a - 1] === value[b - 1]) { a--; b--; }
    range = [start, a];
    data = value.slice(start, b);
  }
  nativeInput(kind, data, range);
});
initThemes();
initKeyboard();
initControls();
initHistory();
initReading();
initAccount();
initDisplay();
initStudio();
})();
