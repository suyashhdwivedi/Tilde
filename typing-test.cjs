const {chromium}=require('playwright-core'),{pathToFileURL}=require('url'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:process.argv[2]||'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1200,height:850}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://**/*',r=>r.abort());
 await p.goto(pathToFileURL(path.resolve(process.argv[3]||'outputs/Tilde.html')).href);
 await p.evaluate(fs.readFileSync('typing-scenarios.js','utf8'));
 const data=await p.evaluate(()=>window.tildeTest);console.log(data);
 assert.ok(data.ok);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
