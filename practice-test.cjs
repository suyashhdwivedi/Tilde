const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({reducedMotion:'reduce',viewport:{width:1120,height:920}});p.setDefaultTimeout(3000);
 const errors=[];p.on('pageerror',e=>{errors.push(e);console.log(e)});
 await p.route('https://**/*',r=>r.abort());
 await p.goto(require('url').pathToFileURL(require('path').resolve('outputs/Tilde.html')).href);
 const click=s=>p.click(s), see=s=>p.waitForSelector(s), content=s=>p.textContent(s);
 await click('#start-practice');await click('#zen');await p.keyboard.type('test');await p.keyboard.press('Enter');await see('#results');
 await p.reload();await click('#start-practice');await click('#history-open');await see('#log-empty');
 await p.reload();await click('#sign-in');await click('#data-panel summary');await click('#remember');
 await Promise.all([p.waitForEvent('load'),click('#accept')]);
 await click('#start-practice'); await click('#words');await click('#counts [data-length="10"]');
 const passage=()=>p.locator('#lines .word').allTextContents();
 console.log(await passage());
 const typeAll=async(mistakes)=>{
 let i=0;
 while(await p.isVisible('#test')&&i++<60){
 let word=await content('#lines .word.active');
 if(mistakes && i<=3){await p.keyboard.type('1');await p.keyboard.press('Backspace')}
 await p.keyboard.type(word); if(await p.isVisible('#test')) await p.keyboard.press('Space');
 }
 await see('#results');
 };
 await typeAll(true);console.log(await content('#coach'));
 await p.screenshot({path:'outputs/result.png',fullPage:true});
 await click('.letter-tools summary');await click('.letter-tools .target-keys');await see('#focus-label');console.log(await passage());
 await typeAll(false);await click('#new-test');assert.equal(await content('#counter'),'0/10');
 await p.reload();await click('#start-practice');await click('#history-open');await see('#log-data');assert.equal(await content('#lesson-total'),'2');
 await p.selectOption('#trend-type','accuracy');await click('#insights summary');
 await p.screenshot({path:'outputs/history.png'});
 for (const width of [320,390,768]) {
 await p.setViewportSize({width,height:740});
 console.log(await p.locator('#practice').evaluate(el=>[el.clientWidth,el.scrollWidth]));
 }
 await click('[data-filter=focus]');assert.equal(await content('#lesson-total'),'1');
 await click('#lesson-items button');await click('#practice-again');await see('#focus-label');
 await p.reload();await click('#sign-in');await click('#data-panel summary');await click('#clear-device');
 await Promise.all([p.waitForEvent('load'),click('#accept')]);
 await click('#start-practice');await click('#history-open');await see('#log-empty');
 assert.deepEqual(errors,[]);console.log('passed session, opt-in, reload, history and clear');
 }finally{await b.close()}
})();
