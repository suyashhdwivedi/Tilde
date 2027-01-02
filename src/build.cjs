const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(path.join(__dirname, '../outputs'), {recursive: true});
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const font = file => fs.readFileSync(path.join(__dirname, file + '.ttf')).toString('base64');
const {url,publishableKey} = require('../supabase.json');
const config = {url,publishableKey};
if (typeof url!=='string'||typeof publishableKey!=='string') throw Error('Account settings must be strings');
if ((config.url || config.publishableKey) && (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(config.url) ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(config.publishableKey))) throw Error('Use the Supabase project URL and a public sb_publishable_ key only.');
const sdk = read('sdk.js');
const html = read('index.html')
  .replace('/* STYLE */', () => read('style.css') + '\n' + read('panels.css') + '\n' + read('adaptive.css') + '\n' + read('history.css') + '\n' + read('welcome.css') + '\n' + read('reading.css') + read('coach.css')+read('account.css')+read('display.css')+read('studio.css'))
  .replace('<!-- STUDIO -->',()=>read('studio.html'))
  .replace('<!-- ACCOUNT -->',()=>read('account.html').replace('<!-- NOTICES -->',()=>require('./legal.cjs').dialogs))
  .replace('/* SCRIPT */', () => sdk + '\n' + ['app.js','stories.js','reading.js','downloads.js','passage.js','editor.js','scores.js','controls.js','history.js','coach.js','studio.js','patterns.js','input.js'].map(read).join('\n\n'))
  .replace('/* ACCOUNT CODE */',()=>read('account.js')+'\n'+read('privacy-ui.js'))
  .replace('/* PROJECT */',()=>JSON.stringify(config))
  .replace('/* FONT LICENSE */', () => read('../LICENSE')+'\n'+read('OFL.txt')+'\n'+read('third-party.txt').replaceAll('-->', '-- >'))
  .replace('REGULAR_FONT', font('regular'))
  .replace('BOLD_FONT', font('bold'));
const output = path.join(__dirname, '../outputs');
const marker = '<!-- SITE LINKS -->';
fs.writeFileSync(path.join(output, 'Tilde.html'), html.replace(marker, ''));
