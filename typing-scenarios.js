// Run in an isolated test page. Drive only public controls and read displayed results.
(async()=>{
 const q=s=>document.querySelector(s), click=s=>q(s).click();
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const wait=ms=>new Promise(r=>setTimeout(r,ms)), paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const key=(key,repeat=false)=>{
   for(const type of ['keydown','keyup'])q('#capture').dispatchEvent(new KeyboardEvent(type,{key,repeat,cancelable:true,bubbles:true}));
 };
 const type=s=>{for(const c of s)key(c)}, active=()=>q('.word.active').textContent;
 const read=s=>q(s).textContent;
 const results={};
 let seed=42;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 click('#start-practice');click('#zen');await paint();
 const tap=k=>{let n=[...document.querySelectorAll('.key')].find(n=>!n.hidden&&n.dataset.key===k);check(n,'missing '+k);n.click()};
 const cap=q('#capture');
 tap('Shift');tap('a');tap('123');tap('9');tap('!');tap('#+=');tap('[');tap('More');tap('ABC');tap('b');
 check(cap.value==='A9![b',cap.value);
 key('Backspace',true);check(cap.value==='A9![','held Backspace');
 cap.dispatchEvent(new CompositionEvent('compositionstart'));
 cap.dispatchEvent(new CompositionEvent('compositionend',{data:'é'}));
 cap.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertFromComposition',data:'é',cancelable:true}));
 check(cap.value==='A9![é','IME '+cap.value);
 click('#quote');click('#zen');await paint();
 const original=active();
 type('  ');check(!cap.value,'leading space');type(original+'  ');key('Backspace');
 check(cap.value===original,'back over separator');
 type(' ');await paint();
 check(read('#counter')==='1 word','word count '+read('#counter'));check(read('#err')==='0','zen errors');
 window.dispatchEvent(new Event('blur'));check(!q('#paused').hidden,'blur');
 q('#surface').style.width='300px';window.dispatchEvent(new Event('resize'));await paint();
 check(document.querySelectorAll('.word.active').length===1,'resize');
 key(active()[0]);check(q('#paused').hidden,'resume');key('Enter');
 const score=async(name,errors)=>{
   await wait(1200);check(!q('#results').hidden,name+' did not finish');
   results[name]=[read('#final-acc'),read('#final-err')];check(+results[name][1]===errors,name+' '+results[name]);
   click('#new-test');await paint();
 };
 await score('zen',0);
 click('#words');click('#counts [data-length="10"]');await paint();
 const first=active();type('8');key('Backspace');type(first+' ');await paint();
 for(let n=1;n<9;n++){type(active()+' ');await paint()}
 const last=active();type('7');key('Enter');await score('words',1+last.length);
 click('#quote');await paint();
 for(let i=0;i<40 && q('#results').hidden;i++){type(active());if(q('#results').hidden)key(' ');await paint()}
 await score('quote',0);
 click('[data-time="15"]');await paint();
 type(active()+' ');window.dispatchEvent(new Event('blur'));const frozen=read('#counter');await wait(1200);
 check(frozen===read('#counter'),'paused clock');key(active()[0]);
 for(let i=0;i<170&&q('#results').hidden;i++)await wait(100);
 await score('time',0);
 check(!q('#keyboard').hidden,'keyboard');
 window.tildeTest={ok:true,results};
})().catch(e=>window.tildeTest={ok:false,error:e.message,stack:e.stack});
