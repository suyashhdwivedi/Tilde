'use strict';
(() => {
const $ = id => document.getElementById(id);
const root = document.documentElement;
const settings = $('settings'), capture = $('capture'), surface = $('surface');
const track = $('progress').parentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const times = [15, 30, 60, 120], counts = [10, 25, 50, 100];
const palettes = {
  ink: ['high contrast', '#08090b'],
  paper: ['paper', '#f7f4ee'], blue: ['dusty blue', '#7e93a3'], rose: ['rose', '#c9a0a0'],
  charcoal: ['charcoal', '#2e2c28'], midnight: ['midnight', '#324d68'], mulberry: ['mulberry', '#673e55']
};
const modes = ['time', 'words', 'quote', 'zen'];
const choose = (list, value, fallback) => list.includes(value) ? value : fallback;
// Preserve unsaved changes in this tab. Merge records individually so a
// stale disk value cannot replace a better score after a failed write.
// Retain the existing browser keys for saved preferences and personal bests.
const pending = new Map();
const storage = {
  read(name) {
    let disk = {};
    try {
      const data = rememberPractice() ? JSON.parse(localStorage.getItem(profileKey(name))) : null;
      if (data && typeof data === 'object' && !Array.isArray(data)) disk = data;
    } catch { /* This tab can still hold unsaved changes. */ }
    if (name !== 'bests') return pending.get(name) || disk;
    const bests = Object.create(null);
    for (const source of [disk, pending.get(name) || {}]) {
      for (const [mode, score] of Object.entries(source)) {
        if (Number.isFinite(score) && score >= 0) bests[mode] = Math.max(bests[mode] || 0, score);
      }
    }
    return bests;
  },
  save(name, data) {
    if(!rememberPractice()){ pending.set(name,{...data}); return true; }
    try {
      localStorage.setItem(profileKey(name), JSON.stringify(data));
      pending.delete(name);
      return true;
    } catch {
      pending.set(name, { ...data });
      return false;
    }
  }
};
/* ACCOUNT CODE */
const saved = storage.read('preferences');
const prefs = {
  motion: saved.motion !== false, stats: saved.stats !== false, focus: saved.focus === true,
  size: choose(['small','normal','large','xl'], saved.size, 'normal'),
  space: choose(['tight','normal','wide'], saved.space, 'normal'),
  caret: choose(['bar','block','line'], saved.caret, 'bar'),
  theme: choose(Object.keys(palettes), saved.theme, 'paper'),
  mode: choose(modes, saved.mode, 'time'),
  time: choose(times, saved.time, 60), count: choose(counts, saved.count, 25),
  keyboard: saved.keyboard !== false, sound: saved.sound === true, online: saved.fetchApproved === '2.0.2' && saved.online === true
};
let normalMode = prefs.mode;
function save() {
  if (modes.includes(prefs.mode)) normalMode = prefs.mode;
  return storage.save('preferences', {...prefs,fetchApproved:'2.0.2',mode:normalMode});
}
const modeKey = () => prefs.mode === 'time' ? 'time-' + prefs.time :
  prefs.mode === 'words' ? 'words-' + prefs.count : prefs.mode;
const modeLabel = () => prefs.mode === 'time' ? prefs.time + ' seconds' :
  prefs.mode === 'words' ? prefs.count + ' words' : prefs.mode;
const alt = (node, selected) => node.setAttribute('aria-pressed', String(selected));
function button(label, run) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', run);
  return node;
}
function animate(node, frames, options) {
  if (!motionAllowed()) return;
  return node.animate(frames, { easing: 'cubic-bezier(.2,.74,.24,1)', ...options });
}

// Built-in passages stay available without a connection.
const passages = [
  'the swift current pulled the small boat along the old wooden bridge and into the bay',
  'the last light of the evening caught the brass bell above the bakery door',
  'we took the long way home and watched the rain move slowly across the hills',
  'a little wind could turn the whole field silver in the space of a breath',
  'by the time the town woke up the first train was already over the mountain',
  'when the tide went out we found a piece of green glass in a pool of clear water',
  'she put the book back on the shelf and reached for a map of the coast',
  'two birds made a nest in the narrow space between the roof and the apple tree',
  'the first thing he did each morning was open the window and listen to the street',
  'from the top of the hill we could see the path we had taken through the woods',
  'their old clock ran a minute fast and nobody ever thought to set it right',
  'on the way to the station we stopped for warm bread and a paper bag of pears',
  'at noon the shadows of the trees made a quiet place to sit beside the water',
  'a small blue house stood at the end of the lane with a garden full of mint',
  'the room grew quiet as the pianist began to play the music they knew by heart',
  'i left a pencil between the pages so i could come back to the unfinished sketch',
  'only the distant sound of a train broke the stillness of the winter morning',
  'we watched a line of small white sails slip past the end of the stone pier',
  'our longest walk began with a turn down a street we had never noticed before',
  'each day the old man swept the steps and set out a bowl of water for the birds',
  'no one could remember who had planted the plum tree beside the school gate',
  'soft yellow light fell across the desk and made the fresh ink shine on the page',
  'as the clouds began to lift we could see a thin line of snow along the ridge',
  'the path grew wider where the river bent and a second stream came down to meet it',
  'there was enough room on the balcony for two chairs and a pot of rosemary',
  'a letter arrived on friday with a pressed flower tucked inside the folded paper',
  'we sat on the warm steps and named the first stars we could see above the roofs',
  'by late summer the narrow paths in the garden had almost disappeared under leaves',
  'the smell of fresh paint and sawdust drifted out of the workshop into the yard',
  'halfway across the lake the wind died down and the water turned smooth as glass',
  'someone had drawn a row of bright chalk flowers all along the garden wall',
  'a cat stretched in a square of sunlight on the floor of the corner bookshop',
  'it took us all afternoon to find the little path that led back to the lighthouse',
  'the moon was still in the sky when the fishing boats returned to the harbor',
  'a soft summer rain washed the dust from the leaves and filled the empty fountain',
  'with a single twist of the key the music box began to play its familiar tune'
];
const quotes = [
  "A good path invites a detour, and a good book leaves room for your thoughts.",
  "Light travels a long way to draw one small square on the kitchen floor.",
  "You can tell how well you know a city by the shortcuts you take in the rain.",
  "The river never draws the same line twice, even on the quietest day.",
  "Leave a little space between plans. The best parts of a day often happen there.",
  "A small garden is a very good place to learn the difference between hurry and care.",
  "At dusk, the windows of the town become a second sky.",
  "There's a quiet kind of courage in being a beginner again.",
  "A place becomes familiar one ordinary morning at a time.",
  "There are days when the only thing a sentence needs is a shorter ending."
];

