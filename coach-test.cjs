const fs=require('fs'),vm=require('vm'),assert=require('assert/strict')
const read=f=>fs.readFileSync('src/'+f,'utf8')
const env={state:{patterns:{}},prefs:{mode:'words'},saved:{},$:()=>null,TextEncoder}
const lab=vm.runInNewContext(read('studio.js')+'\n'+read('patterns.js')+'\n({rankPatterns,patternLibrary,observePair,pairWords,availableCheck})',env)
const rank=(now,old=[])=>lab.rankPatterns(now,old)
assert.equal(rank({th:[11,3]}).length,0)
assert.equal(rank({th:[12,2]}).length,0)
assert.equal(rank({th:[12,3],qu:[1,1]})[0].key,'th')
assert.equal(rank({th:[6,2]},[{th:[6,1]}])[0].key,'th')
assert.equal(rank({th:[12,4]},[{he:[12,4]}])[0].key,'th')
assert.equal(rank({bogus:[45,45],th:[10,40]}).length,0)
assert.equal(rank({caps:[6,2]})[0].key,'caps')
assert.equal(rank({marks:[6,2]})[0].key,'marks')
for(const key of [...Object.keys(lab.pairWords),'caps','marks','balanced']){
 const lines=lab.patternLibrary[key];assert.equal(new Set(lines).size,3,key)
 for(const line of lines){
  assert(/^[ -~]+$/.test(line));assert(!line.includes('  '))
  if(key!=='balanced')assert((line.match(key==='caps'?/[A-Z]/g:key==='marks'?/[.,!?;:']/g:new RegExp(key,'ig'))||[]).length>=3,key+' '+line)
 }
 assert.equal(lab.availableCheck(key,{}),1)
 assert.equal(lab.availableCheck(key,{[key]:1}),2)
 assert.equal(lab.availableCheck(key,{[key]:2}),0)
}
const word={target:'The,'}
for(const i of [0,1,1,3])lab.observePair(word,i,true)
assert.equal(JSON.stringify(env.state.patterns),JSON.stringify({caps:[1,1],th:[1,1],marks:[1,1]}))
for(const kind of ['custom','retry','mix','paced']){
 env.state={run:{kind},patterns:{}}
 lab.observePair({target:'the'},1,true)
 assert.equal(Object.keys(env.state.patterns).length,0)
}
env.state={patterns:{},groups:[{repeated:true}]}
lab.observePair({target:'the',group:0},1,true)
assert.equal(Object.keys(env.state.patterns).length,0)
console.log('Coach thresholds, ranking, exclusions and 17 distinct drill banks passed.')