import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {normalizeCard,importYDK,exportYDK,importJSON,exportJSON} from '../src/core.js';
import {validateCardResponse,loadCards,CARD_CACHE_SCHEMA} from '../src/cards.js';
import {loadSoloCatalog,reconcilePool} from '../src/duel/solo-catalog.js';
import {support} from '../src/duel/catalog.js';
import {nativeCode} from '../src/duel/card-identity.js';
import {hydrateDeckDates} from '../src/era.js';
import {prepareAIDeck,generateDeck,expandDeck,defaultSide,validateDuelDeck} from '../src/duel/decks.js';
import {fusionRoute,synchroRoute} from '../src/duel/routes.js';
import {lifeOutcome} from '../src/duel/life-effects.js';
import {effectProfile} from '../src/duel/ai-knowledge.js';
import {loadNativeRules} from '../src/duel/native-loader.js';
import {createNativeBackend} from '../src/duel/native-engine.js';
import {previewRecovery} from '../src/duel/recovery.js';

const fetchImpl=async url=>new Response(await readFile(url));
const {cards}=await loadSoloCatalog(fetchImpl),get=name=>cards.find(c=>c.name===name);
const pack=await loadNativeRules({fetchImpl}),engine=createNativeBackend({rules:()=>pack});
const aliases=[
  ['Dark Magician Girl',38033126,38033121],
  ['Dramatic Rescue',80193356,80193355],
  ['Familiar-Possessed - Aussa',31887906,31887905],
  ['Senju of the Thousand Hands',23401840,23401839],
  ['Stardust Dragon',44508095,44508094]
];
for(const [name,art,id] of aliases)test('Native identity, YDK and v1 deck hydration · '+name,()=>{
  const c=get(name),section=name==='Stardust Dragon'?'extra':'main';
  assert.ok(pack.records.has(id)&&pack.scripts['c'+id+'.lua']);
  assert.equal(nativeCode(art),id);
  const archive=validateCardResponse({data:[{...c,id:art}]});
  assert.equal(archive[0].id,id);assert.ok(support({...c,id:art}).ok);
  const file='#'+section+'\n'+art+'\n'+id+'\n'+art+'\n';
  const deck=importYDK(file,archive,'Classic');
  assert.equal(deck.sections[section][0].quantity,3);
  assert.equal(deck.sections[section][0].card.card_images[0].id,art);
  assert.ok(exportYDK(deck).includes(id+'\n'));
  assert.throws(()=>importYDK(file+'!side\n'+id,archive,'Too many'),/Copy limit/);
  deck.sections[section][0].card.id=art;
  const restored=importJSON(exportJSON(deck));
  assert.equal(restored.sections[section][0].card.id,id);
  assert.deepEqual(validateDuelDeck(restored,archive,defaultSide(),{min:0}),[]);
  assert.equal(hydrateDeckDates(deck,new Map([[id,c]])).sections[section][0].card.id,id);
  assert.equal(expandDeck(deck,archive)[section][0].id,id);
});
test('Solo catalog is backed by numeric records and procedures, with diagnosed archive drift',()=>{
  assert.equal(cards.length,4136);
  for(const c of cards){
    const record=pack.records.get(c.id);
    assert.ok(record&&((record.type&17)===17||pack.scripts['c'+c.id+'.lua']),c.name);
  }
  const heart=normalizeCard({...get('Change of Heart'),tcgDate:null});
  assert.equal(heart.tcgDate,'2002-03-29');assert.match(heart.releaseNote,/Starter Deck/);
  assert.equal(normalizeCard({...heart,id:999999998,tcgDate:null}).tcgDate,null);
  assert.match(reconcilePool([get('Stardust Dragon')],[])[0].releaseNote,/pinned/);
});
const aliasCard=name=>({...get(name),id:aliases.find(row=>row[0]===name)?.[1]||get(name).id});
async function directed({hand=[],monsters=[],grave=[],trap,extra=[],main,goal}){
  const body=name=>({card:aliasCard(name)});
  const state=await engine.createMatch([0,1].map(side=>({name:'Alias test',main:Array(40).fill(aliasCard(!side&&main||'Mystical Elf')),extra:side?[]:extra.map(aliasCard)})),{
    cards,seed:19,first:0,initialFields:[{monsters:monsters.map(body),grave:grave.map(body),spells:trap?[{...body(trap),faceUp:false}]:[]},{}],openingHands:[hand.map(aliasCard),[]]
  });
  let s=state,tribute=false,replayed=false;
  try{
    for(let n=0;n<35&&s.turn===1;n++){
      const side=s.actions[0].length?0:1,acts=s.actions[side];
      const name=a=>engine.findCard(s,a.uid||a.target)?.card.name;
      if((s.choice?.selected?.length||s.chain.length)&&!replayed){
        const saved=engine.exportMatch(s),restored=await engine.restoreMatch(saved,{cards});
        assert.equal(engine.exportMatch(restored).detail,saved.detail);engine.destroyMatch(restored);replayed=true;
      }
      const action=acts.find(a=>a.yes)||acts.find(a=>a.type==='ACTIVATE'&&['Dramatic Rescue','Stardust Dragon'].includes(name(a)))||
        acts.find(a=>a.type==='PASS')||acts.find(a=>goal&&['SUMMON','ACTIVATE'].includes(a.type)&&name(a)===goal&&!a.set)||
        acts.find(a=>a.type==='ACTIVATE'&&name(a)==='Dark Hole')||
        (extra.length&&!s.choice?acts.find(a=>a.type==='END'):null)||
        (s.choice||s.reveals?.length?engine.chooseAIAction(s,side):null);
      if(!action)break;
      s=engine.applyAction(s,action,side);
      if(s.players[0].grave.some(c=>c.coreCode===44508094))tribute=true;
    }
    const player=s.players[0],names=zone=>zone.filter(Boolean).map(c=>c.card.name);
    return {field:names(player.monsters),hand:names(player.hand),grave:names(player.grave),tribute,replayed,atk:player.monsters.find(Boolean)?.currentStats?.atk};
  }finally{engine.destroyMatch(s);}
}
test('Dark Magician Girl gains ATK from Dark Magician in the GY',async()=>{
  const result=await directed({monsters:['Dark Magician Girl'],grave:['Dark Magician']});
  assert.equal(result.atk,2300);
});
test('Senju searches a Ritual Monster and the selected card prompt replays',async()=>{
  const result=await directed({hand:['Senju of the Thousand Hands'],main:'Relinquished',goal:'Senju of the Thousand Hands'});
  assert.deepEqual(result.hand,['Relinquished']);assert.ok(result.replayed);
});
test('Familiar-Possessed - Aussa uses both required bodies',async()=>{
  const name='Familiar-Possessed - Aussa',monsters=['Aussa the Earth Charmer','Amazoness Fighter'];
  const result=await directed({monsters,main:name,goal:name});
  assert.deepEqual(result.field,[name]);assert.deepEqual(result.grave,monsters);
});
test('Dramatic Rescue chains to targeting, returns the Amazoness and summons another monster',async()=>{
  const result=await directed({monsters:['Amazoness Fighter'],hand:['Rush Recklessly','Mystical Elf'],trap:'Dramatic Rescue',goal:'Rush Recklessly'});
  assert.deepEqual(result.field,['Mystical Elf']);assert.deepEqual(result.hand,['Amazoness Fighter']);assert.ok(result.grave.includes('Dramatic Rescue'));
});
test('Stardust is Synchro Summoned, tributes to negate Dark Hole and returns at End Phase',async()=>{
  const result=await directed({monsters:['Flamvell Magician','Mystical Elf'],hand:['Dark Hole'],extra:['Stardust Dragon'],goal:'Stardust Dragon'});
  assert.ok(result.tribute);assert.deepEqual(result.field,['Stardust Dragon']);assert.ok(result.grave.includes('Dark Hole'));
});
test('Fusion multiplicities, enablers and non-reusable Synchro materials',()=>{
  for(const [name,material,count] of [['Mokey Mokey King','Mokey Mokey',3],['Cyber End Dragon','Cyber Dragon',3],['Cyber Twin Dragon','Cyber Dragon',2]]){
    const main=Array(count).fill(get(material));
    assert.ok(!fusionRoute(get(name),main));main.push(get('Polymerization'));
    assert.ok(fusionRoute(get(name),main));assert.ok(!fusionRoute(get(name),main.slice(1)));
  }
  assert.ok(!synchroRoute(get('Stardust Dragon'),[get('Mystical Elf'),get('Mystical Elf')]));
  assert.ok(synchroRoute(get('Stardust Dragon'),[get('Flamvell Magician'),get('Mystical Elf')]));
});
test('Authored AI decks stay exact by default, and unverifiable resize requests are rejected',()=>{
  const deck=generateDeck(cards,defaultSide(),[],60),saved=structuredClone(deck);
  const settings={...defaultSide(),source:'saved',size:30};
  assert.deepEqual(prepareAIDeck(deck,cards,settings),saved);
  deck.sections.extra=[{card:get('Cyber End Dragon'),quantity:1}];
  assert.throws(()=>prepareAIDeck(deck,cards,{...settings,resize:true}),/material/);
  assert.deepEqual(deck.sections.main,saved.sections.main);
});
test('LP forecasts preserve recipients, uncertainty, paid costs and negated resolutions',()=>{
  for(const lp of [500,8000]){
    const outcome=(name,details)=>lifeOutcome(effectProfile(get(name)),{lp,foeLP:4000,...details});
    assert.deepEqual(outcome('Abaki'),{self:-500,foe:-500,risk:0});
    assert.equal(outcome('Chain Burst',{recipient:'foe'}).foe,-1000);
    assert.equal(outcome('Chain Burst',{recipient:'self'}).self,-1000);
    assert.equal(outcome('Destruction of Destiny',{milled:2}).self,-2000);
    assert.equal(outcome('Greed',{recipient:'self',draws:3}).self,-1500);
    assert.equal(outcome('X-Saber Pashuul').self,-1000);
    assert.equal(outcome('Supremacy Berry').self,lp<4000?2000:-1000);
    assert.equal(outcome('The Paths of Destiny').risk,2000);
    assert.equal(outcome('Abaki',{cost:200,negated:true}).self,-200);
  }
  assert.equal(effectProfile({desc:'You take 500 damage.'}).intent,'life');
  assert.equal(effectProfile({desc:'Your opponent takes 500 damage.'}).intent,'burn');
});
for(const path of ['scripts-01.json','cards-00.json','ocgcore.sync.wasm','dist/index.js','runtime.json','manifest.json'])test('Reject changed bytes before initialization · '+path,async()=>{
  await assert.rejects(loadNativeRules({fetchImpl:async url=>{
    const bytes=await readFile(url);if(url.pathname.endsWith(path))bytes[0]^=1;
    return new Response(bytes);
  }}),/Cannot verify/);
});
test('Replay verifies legal command identity and native details beyond the old checkpoint',async()=>{
  const deck=expandDeck(generateDeck(cards,defaultSide(),[],17),cards);
  let s=await engine.createMatch([deck,deck],{cards,seed:41});
  try{
    const side=s.actions[0].length?0:1;
    s=engine.applyAction(s,s.actions[side][0],side);
    const save=engine.exportMatch(s);
    await assert.rejects(engine.restoreMatch({...save,detail:'{}'},{cards}),/verification failed/);
    save.history[0].command='tampered';
    await assert.rejects(engine.restoreMatch(save,{cards}),/recorded choices/);
    await assert.rejects(previewRecovery('{"version":2,"savedDuels":[{}],"interruptedDuels":[]}',{engine,cards}),/Invalid saved/);
  }finally{engine.destroyMatch(s);}
});

test('expired archive is readable during refresh and survives 429, 500 and corrupted cache responses',async()=>{
  for(const status of [429,500]){
    const order=[];
    const result=await loadCards({
      cache:{read:async()=>({cards:[get('Change of Heart')],schema:CARD_CACHE_SCHEMA,fetchedAt:1})},
      onStale:stale=>order.push(stale.cards[0].name),
      fetchImpl:async()=>{order.push(status);return new Response(null,{status});}
    });
    assert.deepEqual(order,['Change of Heart',status]);
    assert.equal(result.source,'offline');
  }
  const result=await loadCards({cache:{read:async()=>({cards:[null],schema:CARD_CACHE_SCHEMA,fetchedAt:1})},
    onStale:()=>assert.fail(),fetchImpl:async()=>Response.json({data:[get('Change of Heart')]})});
  assert.equal(result.source,'api');
  assert.equal(result.cards[0].tcgDate,'2002-03-29');
});

test('old localStorage export imports as a separate verified copy and rejects malformed decks and wrong fingerprints',async()=>{
  const deck=expandDeck(generateDeck(cards,defaultSide(),[],21),cards);
  const s=await engine.createMatch([deck,deck],{cards,seed:120,first:0,codeVersion:1});
  try{
    const replay=engine.exportMatch(s);
    delete replay.detail;delete replay.protocol;delete replay.options.codeVersion;
    replay.rulesFingerprint=pack.compatibleFingerprints[0];
    const entry={id:'old',name:'Classic',savedAt:1,replay};
    const backup=()=>JSON.stringify({savedDuels:JSON.stringify([entry]),interruptedDuels:{}});
    const preview=()=>previewRecovery(backup(),{engine,cards,makeId:()=> 'copy'});
    const [restored]=await preview();
    assert.equal(restored.entry.id,'copy');
    assert.equal(restored.entry.replay.checkpoint,replay.checkpoint);
    replay.rulesFingerprint='unknown';await assert.rejects(preview(),/different card database/);
    replay.decks[0].main[0].id=999999999;
    await assert.rejects(preview(),/Unknown or misplaced/);
    assert.equal(entry.id,'old');
  }finally{engine.destroyMatch(s);}
});
