// Entry zero is for practice. Entries one and two are held back for checks.
const patternLibrary={
 th:['The path through the woods bends north. Three brothers follow the trail to the river, where the water runs beneath a stone bridge.',
 'At the theater, Ruth brought the tickets to the booth. They found their seats on the fourth row just as the lights went out.',
 'The weather on Thursday was warm enough for the market. Martha set the cloth on her table and put the fruit in three baskets.'],
 he:['She held the shell to her ear. The sea sounded closer here on the steps than it did from the shelter of the house.',
 'When the chef checked the oven, the bread had a golden crust. He left it on the shelf while he prepared the soup.',
 'Helen helped her friend mend the wheel. They tested the brakes and then headed down the hill together before the rain came.'],
 in:['In the morning, the wind shook the pine trees. A finch kept singing in the branches as thin clouds drifted into the valley.',
 'Five minutes into the game, a player in blue made a winning move. The crowd in the stands began cheering and waving flags.',
 'The train arrived in time for dinner. Inside the station, a man in a green coat was waiting by the ticket window.'],
 er:['Water from the river spilled over the lower stones. A heron stood under the bridge, perfectly still in the summer air.',
 'After dinner, the baker offered her guests a slice of ginger cake. Her brother served tea in silver cups by the fire.',
 'The gardener gathered flowers near the corner of the yard. Butterflies hovered over the lavender until the first shower came.'],
 an:['An orange lantern swung from a branch. A man in a tan jacket held a map and planned a route along the bank.',
 'Anna found an old pan and a handful of beans. She washed the pan, sliced an onion and began to prepare lunch.',
 'A dancer in a blue band ran onto the stage. The band began a new tune and everyone clapped their hands in time.'],
 re:['Read the report before the review. We need three more records from the store to prepare a complete reply to the request.',
 'A red boat rested near the shore. Before the crew returned, a breeze carried the scent of fresh bread across the harbor.',
 'The forest trail reached a clearing where green reeds grew. A narrow stream ran through the trees and disappeared over a ridge.'],
 on:['On Monday the station opened at noon. One long line of passengers formed on the platform next to the last wagon.',
 'A lemon fell on the stone path. The gardener placed it on a wooden bench next to a melon and a bunch of onions.',
 'The moon rose beyond the pond. On the far bank a heron stood on one leg, watching the reflection of the town lights.'],
 ed:['Red leaves covered the shed. We swept the steps, cleaned the windows and painted the faded door before the first guests arrived.',
 'The dog jumped over the fence and raced across the field. It stopped beside a red gate and waited for the farmer.',
 'We packed a lunch and walked up the hill. The clouds lifted and revealed a row of snow covered peaks framed by the trees.'],
 st:['Stay still as the stars start to rise. The last light in the west slowly fades and the forest grows quiet.',
 'A cyclist stopped at the first crossing. She rested against a post and studied the street map before heading east.',
 'The station master checked the list. The fastest train was still outside the city, just past the old stone bridge.'],
 ch:['Each child chose a chair by the arch. The teacher opened a chapter about a cheerful sailor who lived near the beach.',
 'The chef chopped fresh chives and cheese. Each dish came with a peach and a small slice of chocolate cake.',
 'A branch brushed the window of the coach. We watched the church tower disappear as the road reached the orchard.'],
 qu:['A quick question broke the quiet. The quiz required us to arrange four squares in a sequence and explain the final shape.',
 'The queen requested a quiet room. A square window looked out across the courtyard where a quartet played beneath the trees.',
 'We joined the queue near the old quarry. The guide checked our equipment and quickly answered questions about the route.'],
 sh:['Fresh sheets hung in the shade of the shed. A short shower sent us rushing to the washing line to bring them inside.',
 'The fishing boat reached the shore at dusk. A flash of light from the ship showed us the shallow water around the rocks.',
 'She pushed the brush across the shelf. Dust settled on her shoes as sunshine filled the little shop with light.'],
 ou:['Our group found four round stones outside the house. We counted them twice and put them in a pouch for the journey home.',
 'Clouds moved south across the mountains. The sound of thunder grew louder as we made our way back to the village.',
 'A young scout pointed out the route through the woods. We followed the winding path around a fountain and into the courtyard.'],
 ea:['Each team reached the beach before tea. We sat near the sea and watched the waves leave thin lines of foam on the sand.',
 'A teacher read a story about a bear. The children leaned forward to hear the ending before the bell rang for lunch.',
 'The leaves turned gold early that year. A gentle breeze carried them across the meadow toward a stream near the old mill.'],
 caps:['Maya and Ravi met in Delhi on Monday. On Tuesday, Noor took them to see India Gate. Later they called Priya.',
 'Sam and Kim left London in April. By Friday they were in Paris. Tom offered to show them the Seine on Saturday.',
 'Ben sent a card to Mira in June. Her friend Alex brought it from Rome to Berlin. They met on Sunday.'],
 marks:['Ready, steady, go! We crossed the line, checked our times, and sat down. Who won? Nobody knew, so we raced again.',
 'Is it late? The clock stopped, the lights dimmed, and the hall fell silent. Then, at last, the music began!',
 'Bring a coat, a scarf, and warm shoes. Will it snow? Look outside! The street, the garden, and the rooftops are white.'],
 balanced:['A small boat drifted across the lake. We watched from the shore as the morning sun touched the tops of the trees.',
 'After lunch, a quiet crowd gathered beside the stage. The first notes of a familiar tune floated across the square.',
 'At the corner of the garden, a robin landed on the wall. It tilted its head and flew away with a twig.']
};
const coachKey='coach.1';
const patternKeys=[...Object.keys(patternLibrary).filter(k=>k!=='balanced')];
const patternName=k=>({caps:'Capital letters',marks:'Punctuation',balanced:'Balanced practice'})[k]||'“'+k+'”';
function rankPatterns(now,old=[]){
  return patternKeys.map(key=>{
    let tries=0,errors=0,weight=0;
    [now,...old.slice(0,9)].forEach((row,age)=>{
      const pair=row?.[key];
      if(!Array.isArray(pair))return;
      const [n,m]=pair;
      if(!Number.isSafeInteger(n)||!Number.isSafeInteger(m)||n<1||m<0||m>n||n>1000000)return;
      tries+=n;errors+=m;weight+=m/(1+age*.35);
    });
    return {key,tries,errors,score:weight/Math.sqrt(tries+4)};
  }).filter(({key,tries,errors})=>key.length===2?tries>=12&&errors>=3:tries>=6&&errors>=2)
    .sort((a,b)=>b.score-a.score||b.errors-a.errors||b.tries-a.tries);
}
function availableCheck(key,used){
  const n=used[key]||0;
  return n===0?1:n===1?2:0;
}
function coachMemory(){
  const data=storage.read(coachKey);
  const rows=Array.isArray(data.rows)?data.rows.slice(0,9):[];
  const used={};
  for(const k of Object.keys(patternLibrary))if([1,2].includes(data.used?.[k]))used[k]=data.used[k];
  return {rows,used};
}
function completePatterns(){
  if(state.run||prefs.mode==='focus')return;
  const memory=coachMemory();
  state.suggestions=rankPatterns(state.patterns,memory.rows);
  if(Object.keys(state.patterns).length){
    memory.rows.unshift(state.patterns);
    memory.rows.length=Math.min(memory.rows.length,9);
    storage.save(coachKey,memory);
  }
}
function beginPattern(key,baseline,check=false){
  const memory=coachMemory();
  const slot=check?availableCheck(key,memory.used):0;
  if(check&&!slot)return;
  if(check){
    memory.used[key]=slot;
    storage.save(coachKey,memory);
  }
  prefs.mode='exercise';
  reset({source:[patternLibrary[key][slot]],run:{kind:check?'check':'target',key,baseline,
    label:(check?'Fresh check · ':'Practice · ')+patternName(key)}});
  returnToTest(true);
}
function renderPatterns(box){
  const run=state.run;
  if(run&&run.kind!=='target'&&run.kind!=='check')return;
  if(!run&&!state.suggestions)return;
  const block=part(box,'div','pattern-block');
  const used=coachMemory().used;
  const list=state.suggestions||[];
  const line=part(block,'div','pattern-copy');
  const actions=part(block,'div','pattern-actions');
  function action(label,fn){
    const el=button(label,fn);el.className='pill target-keys';actions.append(el);
  }
  function present(key){
    const item=list.find(p=>p.key===key);
    const base=run?.baseline||item;
    const normal=key==='balanced';
    const current=state.patterns[key]||[0,0];
    const display=([n,m])=>n?(n-m)+'/'+n+' correct':'No attempts';
    line.replaceChildren();actions.replaceChildren();
    part(line,'strong','',patternName(key));
    let note=normal||!base?'No clear pattern yet. Try a short passage with a mix of letters.':
      'Recent tests · '+base.errors+' misses in '+base.tries+' attempts.';
    if(run){
      note=normal?'Practice complete.':(base?'Before '+display([base.tries,base.errors])+' · ':'')+
        (run.kind==='check'?'Fresh text ':'Practice ')+display(current)+'.';
      if(run.kind==='check'&&!normal)note+=' One check is a snapshot.';
    }
    if(!normal)note+=key.length===2?' Counts the first attempt at the second letter of each pair.':' Counts the first attempt at each position.';
    const free=availableCheck(key,used);
    if(!free)note+=' No unused checks left for this target.';
    part(line,'p','',note);
    if(!run||run.kind==='check')action(normal?'Balanced drill':'Practice '+(key.length===2?key:patternName(key).toLowerCase()),()=>beginPattern(key,base));
    if(run&&free)action('Try fresh text →',()=>beginPattern(key,base,true));
    const other=list.filter(p=>p.key!==key&&availableCheck(p.key,used)).map(p=>p.key);
    other.push(...Object.keys(patternLibrary).filter(k=>k!==key&&availableCheck(k,used)&&!other.includes(k)));
    if(other.length){
      const pick=part(actions,'select','pattern-select');
      pick.setAttribute('aria-label','Choose another practice target');
      pick.add(new Option('Other targets',''));
      for(const k of other)pick.add(new Option(patternName(k),k));
      pick.onchange=()=>{if(pick.value)beginPattern(pick.value,list.find(p=>p.key===pick.value))};
    }
  }
  present(run?.key||list[0]?.key||'balanced');
}