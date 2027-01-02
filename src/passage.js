let state, geometry, frame, idleTimer, resultFrame, chartData, wrapAnimation;
const endless = () => prefs.mode === 'time' || prefs.mode === 'zen';
const current = () => state.words[state.index];
const isLast = () => !endless() && state.index === state.words.length - 1;
const zenMinimum = 15000;
const lettersOf = str => Array.from(str);
const correctWord = w => w.typed === w.target;
function appendPassage() {
  const g = state.groups.length;
  if (g === state.passages.length) extendReading();
  const group = { start: state.words.length, rows: null };
  if(!state.run){
    const id=fingerprint(state.passages[g]);
    group.repeated=recently.has(id)||state.seenStarts.has(id);
    state.seenStarts.add(id);
  }
  for (const target of state.passages[g].split(' ')) {
    state.words.push({ target, typed: '', length: 0, group: g, index: state.words.length });
  }
  group.end = state.words.length;
  state.groups.push(group);
}
function reset({ repeat = false, opening = false, source = null, books = [], run = null } = {}) {
  if (repeat && state?.run?.kind === 'custom') return;
  if (repeat) run = {...state.run,kind:'retry',label:'Retry'};
  if (!source && !repeat && !modes.includes(prefs.mode)) prefs.mode = normalMode;
  const previousRun = state?.run;
  if (previousRun?.kind === 'custom') clearPassageContent();
  const passages = source ? source.slice() : repeat ? state.passages.slice() : [];
  const credits = repeat ? state.books.slice() : Array.isArray(books) ? books.slice() : [];
  while (credits.length<passages.length) credits.push('');
  stopClock();
  cancelAnimationFrame(resultFrame);
  clearTimeout(idleTimer);
  closeCounts();
  releaseAll();
  clearComposition();
  chartData = null;
  state = {
    run, patterns:{}, seenStarts:new Set(), books: credits, reserved: new Set(run ? [] : passages.map(fingerprint)), nextPart: repeat ? state.nextPart : null, through: -1,
    phase: 'ready', words: [], index: 0, passages, groups: [], letters: {}, hits: 0, misses: 0, skipped: 0,
    elapsed: 0, started: 0, samples: [[0, 0]], sampleStep: 1000, nextSample: 1000,
    dirtyWords: new Set(), correct: 0, top: 0, cursorRow: 0, nodes: new Map(), rendered: new Map(), selection: [0, 0]
  };
  if (previousRun && !run) scheduleChapter(500);
  if (run) stopDownloads();
  runDisplay(run);
  appendPassage();
  if (prefs.mode === 'exercise') while (state.groups.length < passages.length) appendPassage();
  $('focus-label').hidden = prefs.mode !== 'focus';
  $('results').hidden = true;
  $('focus-view').hidden = false;
  $('test').hidden = $('dock').hidden = false;
  $('paused').hidden = true;
  $('review').open = $('breakdown').open = false;
  $('comparisons').replaceChildren();
  $('lines').replaceChildren();
  text('announcement', '');
  feedback('');
  surface.classList.remove('suspended');
  surface.classList.add('idle');
  track.hidden = prefs.mode === 'zen';
  $('finish').hidden = prefs.mode !== 'zen';
  $('finish').disabled = true;
  $('progress').style.transition = 'none';
  $('progress').style.transform = 'translateX(-100%)';
  track.setAttribute('aria-valuenow', '0');
  capture.value = '';
  capture.removeAttribute('aria-invalid');
  setKeyboardLayer(0);
  syncControls();
  measure();
  promptText();
  stats(0);
  if (!opening) animate($('workspace'), [{opacity: .3, transform: 'translateY(3px)'}, {opacity: 1, transform: 'none'}], {duration: 220});
}
function promptText() {
  const upcoming = state.words.slice(state.index + 1, state.index + 7).map(w => w.target);
  text('prompt', 'Type ' + current().target + '.' + (upcoming.length ? ' Next words: ' + upcoming.join(' ') + '.' : ' Last word.'));
  if (state.phase === 'running' && !$('feedback').textContent) text('announcement', 'Next word, ' + current().target);
}
function feedback(message) {
  text('feedback', message);
}
function measure() {
  if (!state || onHome() || state.phase === 'finished') return;
  const sample = document.createElement('span');
  sample.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;top:0;left:0;';
  sample.textContent = 'm'.repeat(80);
  surface.append(sample);
  const cell = sample.getBoundingClientRect().width / 80;
  sample.remove();
  const style = getComputedStyle(surface);
  const pitch = parseFloat(style.lineHeight);
  const rows = parseInt(style.getPropertyValue('--rows'), 10);
  const columns = Math.max(12, Math.floor((surface.clientWidth - 2) / cell));
  if (state.lines && !state.reflow && geometry.cell === cell && geometry.pitch === pitch &&
      geometry.rows === rows && geometry.columns === columns) return;
  geometry = { cell, pitch, rows, columns };
  surface.style.setProperty('--cell', cell + 'px');
  surface.classList.add('no-motion');
  layout();
  renderRows(true);
  placeCaret(true);
  void $('caret').offsetWidth;
  surface.classList.remove('no-motion');
}

// Keep plain text and edits for retry and backtracking. Only the active
// passage and its neighbors participate in layout, even after hours of Zen.
function size(w) {
  return Math.max(w.target.length, Math.min(geometry.columns, w.target.length + 8, w.length));
}
function layout() {
  const g = current().group;
  if (g>state.through) {
    state.through = g;
    if (!state.run) remember(state.passages[g],state.books[g]);
  }
  if (endless()) while (state.groups.length < g + 4) appendPassage();
  state.group = g;
  state.lines = [];
  for (let i = Math.max(0, g - 1); i < Math.min(state.groups.length, g + 4); i++) {
    const group = state.groups[i];
    if (!group.rows || group.columns !== geometry.columns) {
      group.rows = [];
      group.columns = geometry.columns;
      let col = 0, row;
      for (let j = group.start; j < group.end; j++) {
        const word = state.words[j], len = size(word);
        if (!row || col + len > geometry.columns) {
          row = {start:j, end:j};
          group.rows.push(row);
          col = 0;
        }
        word.row = row;
        word.col = col;
        row.end++;
        col += len + 1;
      }
    }
    state.lines.push(...group.rows);
  }
}
function renderRows(instant = false) {
  const {pitch, cell, rows} = geometry;
  const reading = current().row;
  const cursor = state.lines.indexOf(reading);
  const top = Math.min(Math.max(0, state.lines.length - rows), Math.max(0, cursor - Math.max(0, rows - 2)));
  const first = Math.max(0, top - 1), end = Math.min(state.lines.length, top + rows + 1);
  const newNodes = new Map(), newLines = new Map();
  let previous;
  for (let k = first; k < end; k++) {
    const row = state.lines[k];
    const line = state.rendered.get(row.start) || document.createElement('div');
    line.className = 'line' + (row === reading ? ' reading' : '');
    line.style.transform = 'translateY(' + (k - top) * pitch + 'px)';
    if (line.row !== row || instant) {
      const frag = document.createDocumentFragment();
      for (let j = row.start; j < row.end; j++) {
        const word = state.words[j];
        const span = state.nodes.get(j) || document.createElement('span');
        span.style.width = size(word) * cell + 'px';
        paintWord(word, span);
        frag.append(span);
      }
      line.replaceChildren(frag);
      line.row = row;
    }
    for (let j = row.start; j < row.end; j++) newNodes.set(j, line.children[j - row.start]);
    if (!line.isConnected) $('lines').insertBefore(line, previous ? previous.nextSibling : $('lines').firstChild);
    previous = line;
    newLines.set(row.start, line);
  }
  for (const [id, old] of state.rendered) if (!newLines.has(id)) old.remove();
  state.nodes = newNodes;
  state.rendered = newLines;
  state.scroll = Math.sign(state.lines[top].start - state.top);
  state.top = state.lines[top].start;
  state.offset = cursor - top;
}
function placeCaret(instant = false) {
  const word = current();
  const {pitch, cell} = geometry;
  const cursor = lettersOf(word.typed.slice(0, state.selection[1])).length;
  const x = (word.col + Math.min(cursor, size(word))) * cell;
  const y = state.offset * pitch;
  const target = 'translate(' + x + 'px,' + y + 'px)';
  const caret = $('caret');
  const wrap = word.row.start !== state.cursorRow;
  const scroll = state.scroll;
  if (instant || wrap) {
    wrapAnimation?.cancel();
    caret.style.transition = 'none';
    caret.style.transform = target;
    // Avoid a forced layout on every wrap. Restore the transition on the next move.
    if (instant) caret.style.transition = '';
    if (wrap && scroll && !instant) {
      // Follow the row at the same speed, without drifting sideways on the first letter.
      wrapAnimation = animate(caret, [
        { translate: '0 ' + scroll * pitch + 'px' },
        { translate: '0 0' }
      ], { duration: 135 });
    }
  } else {
    if (caret.style.transition) caret.style.transition = '';
    caret.style.transform = target;
  }
  state.cursorRow = word.row.start;
  state.scroll = 0;
}
function paintWord(word, node = state.nodes.get(word.index)) {
  if (!node) return;
  const {typed, target, index} = word;
  if (node.onclick) node.onclick = null;
  if (index > state.index || (index < state.index && correctWord(word))) {
    node.className = index > state.index ? 'word' : 'word done';
    node.textContent = target;
    return;
  }
  if (index < state.index) {
    node.className = 'word bad';
    node.textContent = lettersOf(typed).slice(0, size(word)).join('');
    const missing = target.length - word.length;
    if (missing > 0) {
      const gaps = document.createElement('span');
      gaps.className = 'missing';
      gaps.textContent = '·'.repeat(missing);
      node.append(gaps);
    }
    node.onclick = event => {
      event.stopPropagation();
      feedback(comparison(word));
    };
    return;
  }
  // Retain the active letter nodes across edits, including selection changes.
  if (node.className !== 'word active') {
    node.className = 'word active';
    node.replaceChildren();
  }
  const actual = lettersOf(typed);
  const width = size(word);
  while (node.childElementCount > width) node.lastElementChild.remove();
  let offset = 0;
  for (let i = 0; i < width; i++) {
    const c = node.children[i] || node.appendChild(document.createElement('span'));
    const glyph = target[i] ?? actual[i];
    if (c.textContent !== glyph) c.textContent = glyph;
    let style = offset === state.selection[1] && i <= actual.length ? 'next' : '';
    if (i < actual.length) {
      style = i >= target.length ? 'extra' : actual[i] === target[i] ? 'right' : 'wrong';
      if (offset >= state.selection[0] && offset < state.selection[1]) style += ' selected';
      offset += actual[i].length;
    }
    if (c.className !== style) c.className = style;
  }
}
function comparison(word) {
  const missing = word.target.length - word.length;
  const value = word.length > 15 ? lettersOf(word.typed).slice(0, 12).join('') + '… +' + (word.length - 12) : word.typed;
  return 'typed “' + value + '” · expected “' + word.target + '”' + (missing > 0 ? ' · ' + missing + ' missing' : '');
}
