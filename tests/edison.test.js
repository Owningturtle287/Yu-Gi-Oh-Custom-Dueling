import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadNativeRules} from '../src/duel/native-loader.js';
import {createNativeBackend} from '../src/duel/native-engine.js';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';
import {defaultSide,poolFor,generateDeck,validateDuelDeck,prepareAIDeck} from '../src/duel/decks.js';
import {edisonCatalog,edisonLimit,edisonStatus,edisonWarnings,originalEffects,restriction} from '../src/duel/edison.js';
import {createResponsePolicy,responseOffer} from '../src/duel/responses.js';

const fetchImpl=async url=>new Response(await readFile(url));
const pack=await loadNativeRules({fetchImpl});
const lab=(await loadSoloCatalog(fetchImpl)).cards,cards=edisonCatalog(lab);
const settings={...defaultSide(),format:'edison'};
const get=name=>{const card=cards.find(c=>c.name===name);assert.ok(card,name);return card;};
const body=name=>({card:get(name)}),set=name=>({...body(name),faceUp:false});
const engine=createNativeBackend({rules:()=>pack});
const decks=[0,1].map(()=>({main:Array(40).fill(get('Mystical Elf')),extra:[],name:'Timing fixture'}));
const start=(hand=[],fields=[{},{}],rulesVersion=4)=>engine.createMatch(decks,{
  seed:5,first:0,rulesVersion,openingHands:[hand.map(get),[]],initialFields:fields
});
function play(s,type,side=0){
  const a=s.actions[side].find(a=>a.type===type);
  assert.ok(a,'Expected '+type+' for '+side);
  return engine.applyAction(s,a,side);
}
test('Edison archive reconciles promos, Duel Terminal and the complete March list with the installed pack',()=>{
  assert.equal(new Set(cards.map(c=>c.id)).size,3675);
  assert.deepEqual([0,1,2,3].map(n=>cards.filter(c=>edisonLimit(c)===n).length),[43,70,19,3543]);
  assert.equal(poolFor(cards,settings).length,3632);
  for(const name of ['Genesis Dragon','Darkness Neosphere','Orichalcos Shunoros','Thunder King Rai-Oh','Exodius the Ultimate Forbidden Lord']){
    assert.ok(get(name).tcgDate<'2010-04-24');
    assert.ok(edisonLimit(get(name)));
  }
  for(const name of ['X-Saber Pashuul','X-Saber Wayne','Effect Veiler']){
    assert.equal(cards.some(c=>c.name===name),false);
    assert.equal(edisonStatus(lab.find(c=>c.name===name)),'Outside Edison');
  }
  assert.equal(edisonLimit(get('Pot of Greed')),0);
  assert.equal(edisonLimit(get('Sangan')),1);
  assert.equal(edisonLimit(get('Honest')),2);
  assert.equal(edisonLimit(get('Book of Moon')),3);
});
test('Edison sideboards, generated decks and AI resize share the same limits',()=>{
  const d=generateDeck(cards,{...settings,size:30},[],217);
  assert.equal(d.sections.main.reduce((n,e)=>n+e.quantity,0),40);
  assert.deepEqual(validateDuelDeck(d,cards,settings),[]);
  for(const mode of ['random','balanced']){
    const resized=prepareAIDeck(d,cards,{...settings,size:60,mode},12);
    assert.deepEqual(validateDuelDeck(resized,cards,settings),[]);
  }
  const check=(card,quantity)=>({card,quantity});
  d.sections.main=[check(get('Sangan'),1)];
  d.sections.side=[check(get('Sangan'),1),check(get('Pot of Greed'),1),check(lab.find(c=>c.name==='Effect Veiler'),1)];
  d.sections.extra=[check(get('Goyo Guardian'),1)];
  assert.match(restriction(d,get('Goyo Guardian')),/Maximum 1/);
  assert.equal(edisonWarnings(d).length,3);
  const issues=validateDuelDeck(d,cards,settings,{min:30}).join(' ');
  for(const message of [/40–60/,/Sangan: maximum 1/,/Pot of Greed · Forbidden/,/Effect Veiler · Outside Edison/])assert.match(issues,message);
});
test('opening draw, historical scripts and replay version are isolated from Lab',async()=>{
  for(const rulesVersion of [4,3,4]){
    const s=await engine.createMatch(decks,{seed:42,rulesVersion,first:1});
    const save=engine.exportMatch(s);
    assert.deepEqual(s.players.map(p=>p.hand.length),[5,rulesVersion===4?6:5]);
    assert.equal(save.options.rulesVersion,rulesVersion);
    const resumed=await engine.restoreMatch(save,{cards:lab});
    assert.equal(engine.exportMatch(resumed).checkpoint,save.checkpoint);
    engine.destroyMatch(s);engine.destroyMatch(resumed);
  }
  for(const c of cards.filter(c=>originalEffects[c.id])){
    const s=await start([c.name]);
    assert.equal([...s.players[0].hand,...s.players[0].extra].find(item=>item.card.id===c.id)?.card.desc,originalEffects[c.id]);
    engine.destroyMatch(s);
  }
});
test('ignition priority goes to the summoner before Torrential Tribute and costs cannot be auto-passed',async()=>{
  const policy=createResponsePolicy();
  const fields=[{},{spells:[set('Torrential Tribute')]}];
  let s=play(await start(['Cannon Soldier'],fields),'SUMMON');
  assert.equal(s.window.priority,0);
  assert.equal(policy.action(s,s.actions[0],'auto'),null);
  const offered=responseOffer(s,s.actions[0]);
  assert.equal(offered.cards[0].card.card.name,'Cannon Soldier');
  s=play(s,'ACTIVATE');
  policy.passTurn(s);
  assert.equal(policy.action(s,s.actions[0]),null);
  s=play(s,'CHOOSE');
  assert.equal(s.players[1].lp,7500);
  engine.destroyMatch(s);
  s=play(await start(['Cannon Soldier'],fields),'SUMMON');
  s=play(s,'PASS');
  assert.equal(s.window.priority,1);
  s=play(s,'ACTIVATE',1);
  assert.equal(s.players[0].monsters.filter(Boolean).length,0);
  engine.destroyMatch(s);
});
test('Edison replaces a field, takes Synchros with Brain Control, and starts a chain for Quickdraw before sending',async()=>{
  let s=play(await start(['Forest'],[{}, {field:[body('Umi')]}]),'ACTIVATE');
  assert.equal(s.players[0].field.card.name,'Forest');
  assert.ok(!s.players[1].field);
  assert.ok(s.players[1].grave.some(c=>c.card.name==='Umi'));
  engine.destroyMatch(s);
  s=play(await start(['Brain Control'],[{}, {monsters:[body('Stardust Dragon')]}]),'ACTIVATE');
  assert.equal(s.players[0].lp,7200);
  assert.equal(s.actions[0][0].label,'Stardust Dragon');
  engine.destroyMatch(s);
  s=play(await start(['Quickdraw Synchron','Mystical Elf']),'ACTIVATE');
  assert.equal(s.chain[0].card.name,'Quickdraw Synchron');
  assert.equal(s.players[0].grave.length,0);
  assert.ok(s.actions[0].some(a=>a.label==='Mystical Elf'));
  engine.destroyMatch(s);
});
test('Auto clears the three routine opening checks but keeps chains, with one notice per negated link',async()=>{
  const policy=createResponsePolicy();
  let s=await start([],[{spells:[set('Scapegoat')]},{}]);
  for(const phase of ['draw','draw','standby']){
    assert.equal(s.phase,phase);
    assert.equal(policy.action(s,s.actions[0],'field'),null);
    assert.equal(policy.action(s,s.actions[0],'auto')?.type,'PASS');
    s=play(s,'PASS');
  }
  assert.equal(s.phase,'main1');
  engine.destroyMatch(s);
  s=play(await start(['Dian Keto the Cure Master','Chain Strike']),'ACTIVATE');
  assert.equal(policy.action(s,s.actions[0],'auto'),null);
  s=play(s,'ACTIVATE');
  assert.deepEqual(s.lastChain.links.map(l=>l.link),[2,1]);
  assert.deepEqual(s.players.map(p=>p.lp),[9000,7200]);
  engine.destroyMatch(s);
  s=play(await start(['Dian Keto the Cure Master'],[{},{spells:[set('Solemn Judgment')]}]),'ACTIVATE');
  s=play(s,'ACTIVATE',1);
  assert.deepEqual(s.lastChain.links.map(l=>l.status),['resolved','negated']);
  assert.equal(s.log.filter(e=>e.effectNotice?.stage==='negated').length,1);
  assert.deepEqual(s.players.map(p=>p.lp),[8000,4000]);
  engine.destroyMatch(s);
});
