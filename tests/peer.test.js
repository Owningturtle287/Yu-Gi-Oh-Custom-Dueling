import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {checksum} from '../src/duel/verify.js';
import {readSignal,signalText} from '../src/peer-link.js';
import {localHost,roomLinks,homeAddresses} from '../scripts/local-host.mjs';
import {createNativeBackend} from '../src/duel/native-engine.js';
import {loadNativeRules} from '../src/duel/native-loader.js';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';
import {edisonCatalog} from '../src/duel/edison.js';
import {readPeerDeck,hostGame} from '../src/duel/peer-match.js';

const fetchImpl=async url=>new Response(await readFile(url));
const pack=await loadNativeRules({fetchImpl,wasmBinary:await readFile('vendor/ocgcore/lib/ocgcore.sync.wasm')});
const {cards}=await loadSoloCatalog(fetchImpl);
const byName=name=>cards.find(c=>c.name===name);
const pool=edisonCatalog(cards);
const main=pool.filter(c=>c.type==='Normal Monster'&&c.level<=4).slice(0,40).map(c=>c.id);
const deck={main,extra:[],side:[]};
async function scripted(hands,initialFields){
  const engine=createNativeBackend({rules:()=>pack});
  return hostGame([deck,deck],cards,'lab',{...engine,createMatch:(decks,options)=>
    engine.createMatch(decks,{...options,seed:17,first:1,openingHands:hands.map(list=>list.map(byName)),initialFields})});
}
function act(game,seat,pick){
  const {actions,revision}=game.view(seat),action=actions[0].find(typeof pick==='string'?a=>a.type===pick:pick);
  assert.ok(action,'Expected '+pick+' at revision '+revision);
  assert.ok(game.advance(seat,{kind:'action',revision,id:action.id}));
}
test('local HTTP pack checks agree with native digests at padding boundaries',()=>{
  for(const n of [0,3,55,56,63,64,65,127,128,74568]){
    const data=Buffer.alloc(n,127);assert.equal(checksum(data),createHash('sha256').update(data).digest('hex'));
  }
});
test('pairing accepts complete data-only invites and rejects truncated or wrong-direction replies',()=>{
  const offer={type:'offer',sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'};
  const code=signalText(offer);
  assert.deepEqual(readSignal('https://example.org/#multiplayer/'+code,'offer'),offer);
  assert.throws(()=>readSignal(code,'answer'));
  assert.throws(()=>readSignal(code.slice(0,15),'offer'));
  assert.throws(()=>readSignal(signalText({...offer,sdp:offer.sdp+'m=video 9\r\n'}),'offer'));
});
test('host validates card IDs, sizes and Edison restrictions across all sections',()=>{
  assert.equal(readPeerDeck(deck,pool,'edison').main.length,40);
  for(const bad of [{main:[]},{side:[byName('Pot of Greed').id]},{extra:[main[0]]},{side:[-123]},{side:Array(3).fill(main[0])},{side:Array(16).fill(main[0])}])
    assert.throws(()=>readPeerDeck({...deck,...bad},pool,'edison'));
});
test('one host engine, two perspectives, private zones and legal replies only',async()=>{
  const game=await scripted([['Summoned Skull'],['Pot of Greed','Dark Magician']],[{spells:[{card:byName('Solemn Judgment'),faceUp:false}]},{}]);
  try{
    const guest=game.view(1),host=game.view(0);
    assert.equal(guest.active,0);assert.equal(host.active,1);
    assert.ok(!JSON.stringify(guest).includes('Summoned Skull'));
    assert.ok(!JSON.stringify(guest).includes('Solemn Judgment'));
    assert.ok(!JSON.stringify(host).includes('Dark Magician'));
    for(const v of [host,guest]){
      assert.ok(!v.seed&&!v.aiMemory);
      for(const p of v.players)assert.ok(p.deck.every(c=>!c.card.id&&!c.coreCode&&!c.currentStats));
      assert.ok(v.players[1].hand.every(c=>!c.card.id&&c.hidden));
    }
    const move={kind:'action',id:guest.actions[0].find(a=>a.type==='ACTIVATE').id,revision:0};
    assert.equal(game.advance(0,move),false);
    assert.equal(game.advance(1,{...move,id:'bad'}),false);
    assert.ok(game.advance(1,move));
    assert.equal(game.advance(1,move),false);
    assert.equal(game.view(0).window.priority,0);
    assert.equal(game.view(0).chain[0].side,1);
    assert.equal(game.view(1).chain[0].side,0);
    act(game,0,'ACTIVATE');
    assert.equal(game.view(1).players[1].lp,4000);
    assert.ok(game.view(1).log.some(e=>e.chainNotice?.stage==='negated'));
    assert.equal(game.advance(0,{kind:'surrender',revision:1}),false);
    assert.ok(game.advance(0,{kind:'surrender',revision:2}));
    assert.equal(game.view(1).winner,0);assert.equal(game.view(0).winner,1);
    assert.equal(game.advance(1,{kind:'surrender',revision:3}),false);
  }finally{game.destroy();}
});
test('Ancient Telescope only reveals the affected cards to the designated viewer',async()=>{
  const game=await scripted([[],['Ancient Telescope']]);
  try{
    act(game,1,'ACTIVATE');
    const view=game.view(1);
    assert.equal(view.reveals[0].viewer,0);assert.equal(view.reveals[0].cards.length,5);
    assert.equal(game.view(0).reveals.length,0);
    assert.ok(game.view(0).players[0].deck.every(c=>c.hidden));
    act(game,1,'ACK_REVEAL');
    assert.equal(game.view(1).reveals.length,0);
  }finally{game.destroy();}
});
test('deck ordering is a single checked command and stays private',async()=>{
  const game=await scripted([[],[]],[{},{monsters:[{card:byName('Big Eye'),defense:true,faceUp:false}]}]);
  try{
    act(game,1,a=>['FLIP','POSITION'].includes(a.type));
    for(let i=0;i<8&&!game.view(1).choice?.ordering;i++)
      act(game,1,a=>a.number===5||a.type==='PASS'||a.type==='ACK_REVEAL');
    const {revision,choice}=game.view(1);
    assert.equal(choice.ordering.cards.length,5);assert.equal(game.view(0).choice,null);
    const order=choice.ordering.cards.map(c=>c.index).reverse();
    assert.equal(game.advance(1,{kind:'order',revision,order:[0,0,1,2,3]}),false);
    assert.ok(game.advance(1,{kind:'order',revision,order}));
    assert.equal(game.view(0).revision,revision+1);
  }finally{game.destroy();}
});
test('Wi-Fi links prefer a physical adapter and cannot send a phone to localhost or public IPs',()=>{
  const ips=homeAddresses({
    Loopback:[{address:'127.0.0.1',internal:true}],
    'vEthernet (WSL)':[ {address:'172.30.5.1'} ],
    'Wi-Fi':[{address:'192.168.1.50'},{address:'fe80::a'}],
    'Other':[{address:'203.0.113.34'},{address:'192.168.1.50'}]
  });
  assert.deepEqual(ips,['192.168.1.50','172.30.5.1']);
  const links=roomLinks(ips,'127.0.0.1',4211,'561011');
  assert.equal(links[0].url,'http://192.168.1.50:4211/#multiplayer/561011');
  assert.ok(links[0].image.startsWith('data:image/gif;base64,'));
  assert.notEqual(links[1].image,links[0].image);
  assert.equal(roomLinks(ips,'172.30.5.1',4211,'561011')[0].base,'http://172.30.5.1:4211/');
  assert.deepEqual(roomLinks([],'127.0.0.1',4173,'111111'),[]);
});
test('a room admits two seats and rejects a third, an unknown sender or a cross-origin POST',async()=>{
  const server=localHost('assets');server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(path,body={},source=origin)=>fetch(origin+'/_duel/'+path,{method:'POST',
    headers:{'content-type':'application/json',origin:source},body:JSON.stringify(body)});
  try{
    const {code,token}=await (await post('create')).json();
    assert.match(code,/^\d{6}$/);
    assert.equal((await post('join',{code},'https://example.org')).status,403);
    assert.equal((await post('join',{code})).status,200);
    assert.equal((await post('join',{code})).status,409);
    assert.equal((await post('send',{code,token:'other'})).status,403);
    assert.equal((await post('leave',{code,token})).status,204);
    assert.equal((await post('join',{code})).status,409);
  }finally{server.close();server.closeAllConnections();}
});
