'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');

require('./src/build.cjs');
const html = read('outputs/Tilde.html');
const script = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(script,'Missing inline application script');
new vm.Script(script[1],{filename:'Tilde.html'});
assert.doesNotMatch(html,/REGULAR_FONT|BOLD_FONT|\/\* (STYLE|SCRIPT|FONT LICENSE) \*\//);
const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'Duplicate HTML element ID');

const app = read('src/app.js');
const start = app.indexOf('const passages = [');
assert.ok(start>0);
const shared = [
  'const counts = [10,25,50,100], storage = {read:()=>({})};',
  app.slice(start), read('src/stories.js'), read('src/reading.js'),
  '({builtIn, stories, getChapter, extractChapter, catalog, counts})'
].join('\n');
const {builtIn,stories,getChapter,extractChapter,catalog,counts} = vm.runInNewContext(shared);
assert.ok(stories.length && catalog.size);
for (const item of catalog.values()) {
  assert.match(item.url,/^https:\/\/raw\.githubusercontent\.com\/standardebooks\/[a-z0-9_-]+\/master\/src\/epub\/text\/chapter-\d+\.xhtml$/);
}
function check(index) {
  for (const n of counts) {
    assert.ok(index[n].length,'Missing '+n+'-word practice material');
    for (const {line} of index[n]) {
      assert.equal(line.split(' ').length,n);
      assert.match(line,/^[a-z]+( [a-z]+)*$/);
    }
  }
  assert.ok(index.long.length);
  for (const {line} of index.quote) assert.match(line,/^[a-zA-Z .,']+$/);
}
check(builtIn);
const sample = '<html><section epub:type="chapter"><p>'+stories[0]+'</p></section></html>';
const id = catalog.keys().next().value;
const chapter = getChapter({id, paragraphs:extractChapter(sample)});
assert.ok(chapter);
check(chapter.index);
assert.equal(extractChapter(sample.replace('<p>','<script></script><p>')).length,0);
assert.equal(extractChapter('invalid response').length,0);
assert.equal(getChapter({id:'unknown',paragraphs:[stories[0]]}),undefined);
console.log('Passed offline checks for the HTML bundle, '+catalog.size+' chapter URLs and all word counts.');

const coach = vm.runInNewContext([app.slice(start),read('src/coach.js'),
  '({focusedText,priorities,localDay})'].join('\n'));
for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
  const text=coach.focusedText([letter,'q','z'],'');
  assert.match(text,/^[a-z]+( [a-z]+)*$/);
  for (const key of [letter,'q','z']) assert.ok(text.includes(key));
}
assert.equal(coach.priorities({a:[5,0],b:[40,1],c:[10,2]}).join(''),'cb');
assert.equal(coach.localDay(new Date(2026,2,9))-coach.localDay(new Date(2026,2,8)),1);
console.log('Passed focus passages, priority ranking and calendar checks.');
// The shared interface must build without a public website package.
assert.doesNotMatch(html, /<link[^>]+rel="canonical"|google-site-verification|class="site-links"/);

const lab=vm.runInNewContext(read('src/studio.js')+
 '\n({composeDrill,prepareText,observePair,recommendedPair,parts})',
 {TextEncoder,$:()=>null,prefs:{mode:'time'},saved:{},state:{}});
for(let topic=0;topic<4;topic++)for(let seed=0;seed<6;seed++)for(let bits=0;bits<32;bits++){
 const features=new Set(lab.parts.filter((_,i)=>bits&(1<<i)));
 const line=lab.composeDrill(topic,features,'th',seed);
 assert.match(line,/^[\x21-\x7e]+( [\x21-\x7e]+)*$/);
 assert.equal(lab.prepareText(line).line,line);
 assert.equal(/[0-9]/.test(line),features.has('digits'));
 assert.equal(/[A-Z]/.test(line),features.has('caps'));
 if(features.has('pairs'))assert.match(line,/th/);
 if(features.has('marks'))assert.match(line,/[.?,]/);
 if(features.has('symbols'))assert.match(line,/[{}|&=*]/);
}
for(let n=0;n<11;n++)lab.observePair({target:'the'},1,n<3);
assert.equal(lab.recommendedPair(),undefined);
lab.observePair({target:'the'},1,false);
assert.equal(lab.recommendedPair(),'th');
assert.equal(lab.prepareText(' \n“test”\t<a> ').line,'"test" <a>');
assert.throws(()=>lab.prepareText('abc\0'));
assert.throws(()=>lab.prepareText('é'));
assert.throws(()=>lab.prepareText('a'.repeat(102401)));
console.log('Passed all 768 drill variants, pair evidence threshold and text import checks.');
