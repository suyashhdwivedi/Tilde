// Selection uses the textarea's UTF-16 offsets. Scoring iterates Unicode
// characters, so a single non-BMP character is never two attempts.
function countMatches(value, target) {
  let index = 0, matched = 0;
  for (const c of value) {
    if (index === target.length) break;
    if (target[index++] === c) matched++;
  }
  return matched;
}
function selection() {
  if (capture.value === current().typed) return [capture.selectionStart, capture.selectionEnd];
  return [...state.selection];
}
function syncCapture() {
  const word = current();
  if (capture.value !== word.typed) capture.value = word.typed;
  const [a, b] = state.selection;
  if (a !== capture.selectionStart || b !== capture.selectionEnd) capture.setSelectionRange(a, b);
  const invalid = String(!word.target.startsWith(word.typed));
  if (capture.getAttribute('aria-invalid') !== invalid) capture.setAttribute('aria-invalid', invalid);
}
function moveSelection() {
  if (composing || !state || state.phase === 'finished' || capture.value !== current().typed) return;
  const [a, b] = selection();
  if (a === state.selection[0] && b === state.selection[1]) return;
  state.selection = [a, b];
  queuePaint();
}
function startEdit() {
  const now = performance.now();
  if (state.phase !== 'running') {
    state.phase = 'running';
    surface.classList.remove('suspended');
    state.started = now;
    $('paused').hidden = true;
    scheduleClock();
  }
  if (expired(elapsed(now))) { finish(); return false; }
  takeSamples(elapsed(now));
  if (surface.classList.contains('idle')) surface.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => surface.classList.add('idle'), 750);
  return true;
}
function replaceRange(from, to, insert) {
  const word = current(), initialWidth = size(word);
  const previous = word.typed;
  const before = previous.slice(0, from);
  const updated = before + insert + previous.slice(to);
  state.correct += countMatches(updated, word.target) - countMatches(previous, word.target);
  word.typed = updated;
  word.length = lettersOf(updated).length;
  const pos = from + insert.length;
  state.selection = [pos, pos];
  if (initialWidth !== size(word)) {
    state.groups[word.group].rows = null;
    state.reflow = true;
  }
}
// Capture, scoring and editing stay synchronous even for many input events in a frame.
function queuePaint() {
  if (state.pendingPaint) return;
  // Coalesce synchronous edits without waiting an extra refresh for the first key.
  const run = state;
  run.pendingPaint = true;
  queueMicrotask(() => {
    if (run === state && run.pendingPaint) flushPaint();
  });
}
function revealEdit(message = '') {
  syncCapture();
  state.message = message;
  queuePaint();
}
function flushPaint() {
  state.pendingPaint = false;
  if (state.phase === 'finished') return;
  const w = current();
  let message = state.message || '';
  const moved = state.changedRow;
  for (const word of state.dirtyWords) paintWord(word);
  state.dirtyWords.clear();
  const submit = isLast() && w.length > 0 && !correctWord(w);
  const finishButton = $('finish');
  const hideFinish = prefs.mode !== 'zen' && !submit;
  if (finishButton.hidden !== hideFinish) finishButton.hidden = hideFinish;
  if (finishButton.disabled !== !state.hits) finishButton.disabled = !state.hits;
  const title = submit ? 'Submit this attempt with Space or Enter' : 'Press Enter to finish';
  if (finishButton.title !== title) finishButton.title = title;
  const reflow = state.reflow || state.group !== w.group;
  if (reflow) layout();
  if (reflow || w.row.start !== state.cursorRow) renderRows();
  state.reflow = state.changedRow = false;
  paintWord(w);
  placeCaret();
  // Word count, progress and errors are immediate. The speed meter has its own clock.
  if (moved || isLast() || !w.target.startsWith(w.typed) || w.typed === w.target ||
      state.lastMiss !== state.misses || state.wasComplete) stats(elapsed());
  state.lastMiss = state.misses;
  state.wasComplete = correctWord(w);
  if (submit && !w.target.startsWith(w.typed) && w.length <= size(w)) message = 'expected “' + w.target + '” · edit or press Enter';
  else if (w.length > size(w)) message = (w.length - w.target.length) + ' extra characters · all counted';
  feedback(message);
  if (moved) promptText();
}
function submitLast() {
  const word = current();
  if (!isLast() || !word.length) return;
  state.skipped += Math.max(0, word.target.length - word.length);
  finish();
}
function commitWord() {
  const w = current(), ok = correctWord(w);
  state.skipped += Math.max(0, w.target.length - w.length);
  state.hits++;
  state.correct++; // Only an actual separator between two targets.
  state.index++;
  if (endless() && state.index === state.words.length) appendPassage();
  state.selection = [0, 0];
  state.changedRow = true;
  state.dirtyWords.add(w);
  return ok ? '' : comparison(w);
}
function erase(action, range = selection()) {
  if (state.phase === 'finished' || settings.open) return;
  let [a, b] = range;
  const word = current();
  const forward = action.endsWith('Forward');
  const entire = action.includes('Word') || action.includes('Line');
  if (a === b) {
    if (action === 'deleteByCut' || action === 'deleteByDrag' || action === 'deleteContent') return syncCapture();
    if (forward) {
      if (a >= word.typed.length) return syncCapture();
      b = entire ? word.typed.length : a + String.fromCodePoint(word.typed.codePointAt(a)).length;
    } else if (a > 0) {
      a = entire ? 0 : a - lettersOf(word.typed.slice(0, a)).at(-1).length;
    } else if (!word.length && state.index > 0) {
      if (!startEdit()) return;
      state.index--;
      state.correct--;
      state.changedRow = true;
      state.dirtyWords.add(word);
      const end = current().typed.length;
      state.selection = [end, end];
      if (entire) replaceRange(0, end, '');
      revealEdit('Editing “' + current().target + '”');
      playSound('key', 'Backspace');
      return;
    } else return syncCapture();
  }
  if (!startEdit()) return;
  replaceRange(a, b, '');
  const w = current();
  if (isLast() && correctWord(w)) return finish();
  revealEdit(w.target.startsWith(w.typed) ? 'Deleted · next “' + (w.target[w.length] || 'space') + '”' : comparison(w));
  playSound('key', 'Backspace');
}

// Physical keys, taps, native input, and committed composition all use this
// transaction. Repaint once per batch and keep full input beyond the visual cap.
function insertText(data, range = selection()) {
  if (!data || settings.open || state.phase === 'finished') return;
  const input = data.replace(/\r\n?/g, '\n').normalize('NFC');
  let message = '', lastKey = '', wrong = false, started = false;
  state.selection = range;
  for (const key of input) {
    if (key === '\n') {
      if (prefs.mode === 'zen' && state.hits) return finish();
      if (isLast() && current().length) return submitLast();
      continue;
    }
    const word = current();
    const space = /\s/u.test(key);
    if (space && !word.length) continue;
    if (!started && !startEdit()) return;
    started = true;
    lastKey = key;
    if (space) {
      if (isLast()) return submitLast();
      wrong = !correctWord(word);
      message = commitWord();
    } else {
      const [a, b] = state.selection;
      const pos = lettersOf(word.typed.slice(0, a)).length;
      const hadError = !word.target.startsWith(word.typed);
      wrong = key !== word.target[pos];
      if (!state.run) observePair(word, pos, wrong);
      if (state.run?.kind !== 'custom') recordLetter(word.target[pos], wrong);
      state.hits++;
      if (wrong) state.misses++;
      replaceRange(a, b, key);
      if (isLast() && correctWord(word)) return finish();
      if (wrong) message = word.target[pos] ? 'typed “' + key + '” · expected “' + word.target[pos] + '”' : comparison(word);
      else if (hadError && word.target.startsWith(word.typed)) message = 'Corrected';
      else if (!word.target.startsWith(word.typed)) message = comparison(word);
      else message = '';
    }
  }
  if (!started) return syncCapture();
  revealEdit(message);
  playSound(wrong ? 'error' : 'key', lastKey);
}
function type(key, byWord = false) {
  if (!state || state.phase === 'finished' || settings.open || practice.open || account.open || composing) return;
  closeCounts();
  if (key === 'Backspace' || key === 'Delete') {
    erase('delete' + (byWord ? 'Word' : 'Content') + (key === 'Backspace' ? 'Backward' : 'Forward'));
  } else if (key === 'Enter') {
    if (prefs.mode === 'zen' && state.hits) finish();
    else if (isLast()) submitLast();
  } else insertText(key);
}
