// Run after npm ci when upgrading the SDK. The normal build uses the checked-in bundle.
const fs=require('fs');
const sdk = require('esbuild').buildSync({stdin:{contents:"export {createClient} from '@supabase/supabase-js'",resolveDir:__dirname},bundle:true,format:'iife',globalName:'TildeSDK',minify:true,write:false,platform:'browser',target:'es2022',legalComments:'inline'}).outputFiles[0].text;
const deps=Object.keys(require('./package-lock.json').packages).filter(k=>k.startsWith('node_modules/')&&!k.includes('esbuild'));
const notices=deps.map(dir=>{
  const name=fs.readdirSync(dir).find(n=>/^license/i.test(n));
  if(!name)throw Error('Missing license for '+dir);
  return dir.slice(13)+'\n'+fs.readFileSync(dir+'/'+name,'utf8');
}).join('\n');
fs.writeFileSync('src/third-party.txt',notices);
fs.writeFileSync('src/sdk.js',sdk);
