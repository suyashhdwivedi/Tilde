const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(path.join(__dirname, '../outputs'), {recursive: true});
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const font = file => fs.readFileSync(path.join(__dirname, file + '.ttf')).toString('base64');
const html = read('index.html')
  .replace('/* STYLE */', () => read('style.css') + '\n' + read('panels.css') + '\n' + read('adaptive.css') + '\n' + read('history.css') + '\n' + read('welcome.css') + '\n' + read('reading.css'))
  .replace('/* SCRIPT */', () => ['app.js','stories.js','reading.js','downloads.js','passage.js','editor.js','scores.js','controls.js','history.js','input.js'].map(read).join('\n\n'))
  .replace('/* FONT LICENSE */', () => read('OFL.txt'))
  .replace('REGULAR_FONT', font('regular'))
  .replace('BOLD_FONT', font('bold'));
fs.writeFileSync(path.join(__dirname, '../outputs/Tilde.html'), html);
