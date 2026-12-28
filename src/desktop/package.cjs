const fs=require('node:fs'), path=require('node:path');
process.chdir(__dirname);
fs.writeFileSync('Project.txt',require('../../supabase.json').url+'\n');
const sources = fs.readFileSync('../stories.js','utf8');
const chapters = new Function(sources+'\nreturn Array.from(catalog.values(), x=>x.url);')();
if (!chapters.length || !chapters.every(x=>/^https:\/\/raw\.githubusercontent\.com\/standardebooks\/[a-z0-9_-]+\/master\/src\/epub\/text\/chapter-\d+\.xhtml$/.test(x))) throw Error('Invalid catalog');
fs.writeFileSync('Chapters.txt',chapters.join('\n'));
const html = fs.readFileSync('../../outputs/Tilde.html','utf8').replace("M10 36C24 8 40 56 54 28' stroke=", "M10 36C24 8 40 56 54 28' fill='none' stroke=");
const app = html.replace('</head>','<style>.page, #welcome { min-height:calc(100svh - 1px) } html, dialog, #lesson-text, #comparisons { scrollbar-width:thin; scrollbar-color:var(--muted) var(--paper) }</style></head>').replace('Saved in this browser on this device.', 'Saved on this device in ~tilde.')
  .replace('Browser storage is restricted.','Local storage is restricted.')
  .replaceAll('in this tab only','until you close ~tilde')
  .replaceAll('only in this tab','only until you close ~tilde')
  .replaceAll('before closing it.', 'before closing ~tilde.')
  .replace(/  const link=document\.createElement\('a'\);[\s\S]*?URL\.revokeObjectURL\(link\.href\),10000\);/, "  window.chrome.webview.postMessage('csv:'+csv);")
  .replace('root.ontransitionend = e =>', "window.chrome?.webview?.postMessage(name);\n  root.ontransitionend = e =>");
fs.writeFileSync('desktop.html',app);
fs.writeFileSync('Policy.txt',require('../policy.cjs')(app,require('../../supabase.json').url));
fs.writeFileSync('Notices.txt', [fs.readFileSync('../../LICENSE','utf8'),'Microsoft WebView2 SDK',fs.readFileSync('sdk/LICENSE.txt','utf8'),fs.readFileSync('sdk/NOTICE.txt','utf8'),fs.readFileSync('../third-party.txt','utf8'),'Space Mono',fs.readFileSync('../OFL.txt','utf8')].join('\r\n\r\n'));
async function icon(){
 const {chromium}=require('playwright-core');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const p=await browser.newPage();
  const iconURL=html.match(/rel="icon" href="([^"]+)"/)[1];
  const sizes=[16,20,24,32,40,48,64,96,128,256];
  const images=await p.evaluate(async ({iconURL,sizes})=>{
    const image=new Image();
    image.src=iconURL;
    await image.decode();
    return sizes.map(size=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,size,size);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  },{iconURL,sizes});
  const header=Buffer.alloc(6+images.length*16);
  header.writeUInt16LE(1,2);
  header.writeUInt16LE(images.length,4);
  let offset=header.length;
  const buffers=images.map((str,i)=>{
    const item=Buffer.from(str,'base64'),base=6+16*i;
    header[base]=header[base+1]=sizes[i]%256;
    header.writeUInt16LE(1,base+4);
    header.writeUInt16LE(32,base+6);
    header.writeUInt32LE(item.length,base+8);
    header.writeUInt32LE(offset,base+12);
    offset+=item.length;
    return item;
  });
  fs.writeFileSync('tilde.ico',Buffer.concat([header,...buffers]));
  fs.writeFileSync('ico-check.png',buffers.at(-1));
 }finally{await browser.close()}
}
if (process.argv.includes('--refresh-icon')) {
  icon().catch(e=>{console.error(e);process.exitCode=1});
}
