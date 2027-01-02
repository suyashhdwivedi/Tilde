// A monotonic clock keeps the countdown independent of the display frame rate.
function elapsed(now = performance.now()) {
  return state.elapsed + (state.phase === 'running' ? Math.max(0, now - state.started) : 0);
}
function expired(ms) { return prefs.mode === 'time' && ms >= prefs.time * 1000; }
function rates(ms) {
  const attempts = state.hits + state.skipped;
  const errors = state.misses + state.skipped;
  const perMinute = 12000 / Math.max(1000, ms);
  return {
    wpm: Math.round(state.correct * perMinute),
    raw: Math.round(state.hits * perMinute),
    accuracy: attempts ? Math.round((attempts - errors) / attempts * 100) : 100, errors
  };
}
function clock(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
function stats(ms) {
  const { wpm, accuracy, errors } = rates(ms);
  if (state.run) updateGoals(accuracy,ms);
  text('wpm', wpm);
  text('acc', accuracy);
  text('err', errors);
  $('errors').classList.toggle('has-errors', errors > 0);
  let counter, progress = 0;
  const count = state.index + Number(correctWord(current()));
  if (prefs.mode === 'time') {
    counter = clock(Math.max(0, prefs.time - Math.floor(ms / 1000)));
    progress = ms / (prefs.time * 1000);
  } else if (prefs.mode === 'zen') {
    counter = count + (count === 1 ? ' word' : ' words');
  } else {
    counter = count + '/' + state.words.length;
    const word = state.words[state.index];
    const part = word ? Math.min(1, word.typed.length / word.target.length) : 0;
    progress = (state.index + part) / state.words.length;
  }
  if ($('counter').textContent !== counter) {
    text('counter', counter);
  }
  if (prefs.mode !== 'zen') {
    $('progress').style.transition = prefs.mode === 'time' ? 'none' : 'transform .17s var(--ease)';
    if (prefs.mode !== 'time') $('progress').style.transform = 'translateX(' + (Math.min(99.9, progress * 100) - 100) + '%)';
    const percent = String(Math.min(99, Math.floor(progress * 100)));
    if (track.getAttribute('aria-valuenow') !== percent) track.setAttribute('aria-valuenow', percent);
  }
}
function takeSamples(ms) {
  const samples = state.samples;
  while (state.nextSample <= ms) {
    const at = state.nextSample;
    samples.push([at, rates(at).wpm]);
    // Merge consecutive time buckets before increasing the sample interval.
    if (samples.length > 480) {
      let out = 1;
      for (let i = 1; i < samples.length; i += 2) {
        const a = samples[i], b = samples[i + 1];
        samples[out++] = [b[0], (a[1] + b[1]) / 2];
      }
      samples.length = out;
      state.sampleStep *= 2;
    }
    state.nextSample += state.sampleStep;
  }
}
let clockTimer;
function stopClock() {
  cancelAnimationFrame(frame);
  clearTimeout(clockTimer);
}
function scheduleClock() {
  if (prefs.mode === 'time') frame = requestAnimationFrame(tick);
  else clockTimer = setTimeout(() => tick(performance.now()), 100);
}
function tick(now) {
  if (state.phase !== 'running') return;
  const ms = elapsed(now);
  if (expired(ms)) { finish(); return; }
  takeSamples(ms);
  if (prefs.mode === 'time') $('progress').style.transform = 'translateX(' + (ms / (prefs.time * 10) - 100) + '%)';
  if (Math.floor(ms / 100) !== state.lastDecisecond) {
    state.lastDecisecond = Math.floor(ms / 100);
    stats(ms);
  }
  scheduleClock();
}
function pause() {
  releaseAll();
  if (!state || state.phase !== 'running') return;
  const ms = elapsed();
  if (expired(ms)) { finish(); return; }
  state.elapsed = ms;
  state.phase = 'paused';
  stopClock();
  clearTimeout(idleTimer);
  if (state.pendingPaint) flushPaint();
  $('paused').hidden = false;
  surface.classList.add('idle','suspended');
}
function durationLabel(ms) {
  if (ms === 0) return '0s';
  if (ms < 1000) return 'under 1s';
  if (ms < 59950) return (Math.round(ms / 100) / 10) + 's';
  return clock(Math.round(ms / 1000));
}
function showReview() {
  const box = $('review'), list = $('comparisons');
  const last = state.index;
  let index = 0;
  const add = () => {
    let count = 0;
    while (index <= last && count < 20) {
      const w = state.words[index++];
      if (correctWord(w) || !w.typed) continue;
      if (index - 1 === last && endless() && w.target.startsWith(w.typed)) continue;
      const row = document.createElement('div');
      row.textContent = '“' + w.typed + '” → “' + w.target + '”';
      list.append(row);
      count++;
    }
    $('more').hidden = index > last;
  };
  $('more').onclick = add;
  add();
  box.hidden = !list.childElementCount;
}
function finish() {
  if (state.phase === 'finished' || !state.hits) return;
  const ms = prefs.mode === 'time' ? prefs.time * 1000 : elapsed();
  const score = rates(ms);
  takeSamples(ms);
  const samples = state.samples;
  if (samples.length > 1 && ms - samples[samples.length - 1][0] < 120) samples.pop();
  samples.push([Math.max(1, ms), score.wpm]);
  state.phase = 'finished';
  $('focus-view').hidden = true;
  state.finishedAt = performance.now();
  state.elapsed = ms;
  if (prefs.mode !== 'zen') {
    track.setAttribute('aria-valuenow', '100');
    text('counter', prefs.mode === 'time' ? '00:00' : state.words.length + '/' + state.words.length);
    $('progress').style.transform = 'translateX(0%)';
  }
  stopClock();
  clearTimeout(idleTimer);
  releaseAll();
  closeCounts();
  capture.blur();
  playSound('finish');
  const records = storage.read('bests');
  const key = modeKey();
  const previous = records[key] || 0;
  const run = state.run;
  const qualifies = !run && (prefs.mode !== 'zen' || ms >= zenMinimum);
  const improved = qualifies && score.wpm > previous;
  if (improved) records[key] = score.wpm;
  const record = records[key] || 0;
  const temporary = !run && (improved || pending.has('bests')) && !storage.save('bests', records);
  const notes = [];
  if (ms < 1000) notes.push('WPM uses a 1s minimum.');
  if (!run && !qualifies) notes.push('Zen bests require 15s.');
  if (run?.pace) notes.push((score.wpm>=run.pace?'Reached ':'Below ')+run.pace+' wpm pace.');
  if (run?.accuracy) notes.push((score.accuracy>=run.accuracy?'Reached ':'Below ')+run.accuracy+'% accuracy goal.');
  if (run?.kind==='custom') notes.push('Custom text cleared.');
  if (temporary) notes.push('Best scores are saved in this tab only.');
  if (score.errors) notes.push('Errors include corrected attempts.');
  text('score-note', notes.join(' '));
  $('score-note').hidden = !notes.length;
  text('summary', (run ? run.label : modeLabel()) + (prefs.mode === 'time' ? '' : ' · ' + durationLabel(ms || .01)));
  text('record', (previous && improved ? 'new best ' : 'best ') + (record ? record + ' wpm' : '—'));
  text('score-credit', readingCredit(state.books, current().group+1));
  if (run) text('record','practice only');
  $('retry').hidden = $('coach').hidden = run?.kind === 'custom';
  $('new-test').lastChild.nodeValue = run && !['retry','target','check'].includes(run.kind) ? 'Practice studio' : 'Next test';
  completePatterns();
  if (!run) saveLesson(ms, score, samples);
  if (run?.kind==='custom') {
    $('review').hidden=true;
    $('coach').replaceChildren();
    clearPassageContent();
  } else {
    renderCoach($('coach'), state.letters);
    showReview();
  }
  $('test').hidden = $('dock').hidden = true;
  $('results').hidden = false;
  const values = [
    ['final-wpm', score.wpm, ''], ['final-acc', score.accuracy, '%'],
    ['final-raw', score.raw, ''], ['final-err', score.errors, '']
  ];
  const start = performance.now();
  function count(now) {
    let done = true;
    values.forEach(([id, target, suffix], i) => {
      const t = !motionAllowed() ? 1 : Math.max(0, Math.min(1, (now - start - 80 - i * 60) / 680));
      text(id, Math.round(target * (1 - (1 - t) ** 3)) + suffix);
      if (t < 1) done = false;
    });
    if (!done) resultFrame = requestAnimationFrame(count);
  }
  count(start);
  chartData = samples;
  $('breakdown').open = false;
  if (!settings.open) $('new-test').focus({preventScroll:true});
  const finishedRun = state;
  requestAnimationFrame(() => {
    if (state !== finishedRun) return;
    text('announcement', 'Test complete. ' + score.wpm + ' words per minute, ' + score.accuracy +
      '% accuracy, ' + score.raw + ' raw words per minute and ' + score.errors + (score.errors === 1 ? ' error. ' : ' errors. ') +
      notes.join(' ') + ' Press Enter for a new test.');
  });
}
function drawChart(reveal = false, svg = $('chart'), data = chartData) {
  const width = svg.clientWidth, height = svg.clientHeight;
  if (!width || !height || !data?.length) return;
  const last = data[data.length - 1];
  const interval = Math.max(1, Math.ceil(data.length / width));
  const points = data.filter((pt, i) => i % interval === 0 || pt === last);
  const max = points.reduce((high, p) => Math.max(high, p[1]), 0);
  const unit = Math.max(5, Math.ceil(max / 15) * 5);
  const left = String(unit * 3).length * 7 + 10, right = width - 13, top = 9, bottom = height - 21;
  const x = ms => left + (right - left) * ms / last[0];
  const y = rate => bottom - (bottom - top) * rate / (unit * 3);
  const make = (tag, attrs, label) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, val] of Object.entries(attrs)) node.setAttribute(name, val);
    if (label !== undefined) node.textContent = label;
    svg.append(node);
    return node;
  };
  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  for (let i = 0; i <= 3; i++) {
    const pos = y(unit * i);
    make('line', {x1:left, y1:pos, x2:right, y2:pos, class:'grid'});
    make('text', {x:left - 9, y:pos + 4, 'text-anchor':'end'}, unit * i);
  }
  const steps = Math.min(width < 420 ? 3 : 5, Math.max(1, Math.floor(last[0] / 1000)));
  for (let i = 0; i <= steps; i++) {
    const ms = last[0] * i / steps;
    const label = durationLabel(ms);
    make('text', {x:x(ms), y:height - 5, 'text-anchor': i === steps ? 'end' : 'middle'}, label);
  }
  // Horizontal tangents keep the curve between the neighboring measured values.
  let path = 'M' + left + ' ' + bottom;
  for (let i = 1; i < points.length; i++) {
    const [before, rate] = points[i - 1], [after, next] = points[i];
    const d = (x(after) - x(before)) * .34;
    path += ' C' + (x(before) + d) + ' ' + y(rate) + ' ' + (x(after) - d) + ' ' + y(next) + ' ' + x(after) + ' ' + y(next);
  }
  const trace = make('path', {d:path, class:'trace', pathLength:1});
  const end = make('circle', {cx:right, cy:y(last[1]), r:4.5});
  if (reveal) {
    animate(trace, [{strokeDasharray:'1 1',strokeDashoffset:1}, {strokeDasharray:'1 1',strokeDashoffset:0}], {duration:850, delay:380, fill:'backwards'});
    animate(end, [{opacity:0}, {opacity:1}], {duration:200, delay:1030, fill:'backwards'});
  }
}
