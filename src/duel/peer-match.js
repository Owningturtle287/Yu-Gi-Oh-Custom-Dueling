// The host owns the only rules engine. A client sends identifiers for legal
// replies, never a proposed field, LP value, shuffle or card description.
import {defaultSide,validateDuelDeck,expandDeck} from './decks.js';
import {cardIndex,nativeCode} from './card-identity.js';
import {freshSeed,deriveSeed} from './random.js';
import * as native from './native-engine.js';

export function deckIds(deck){
  return Object.fromEntries(['main','extra','side'].map(zone=>[zone,deck.sections[zone].flatMap(({card,quantity})=>{
    if(!Number.isInteger(quantity)||quantity<1||quantity>3)throw Error('Invalid card quantity.');
    return Array(quantity).fill(nativeCode(card.id));
  })]));
}
export function readPeerDeck(data,cards,format){
  const index=cardIndex(cards),sections={};
  for(const [zone,max] of [['main',60],['extra',15],['side',15]]){
    if(!Array.isArray(data?.[zone])||data[zone].length>max)throw Error('Invalid '+zone+' deck size.');
    sections[zone]=data[zone].map(id=>{
      const card=Number.isSafeInteger(id)&&index.get(nativeCode(id));
      if(!card)throw Error('A card is outside this format.');
      return {card,quantity:1};
    });
  }
  const deck={sections},issues=validateDuelDeck(deck,cards,{...defaultSide(),format});
  if(issues.length)throw Error(issues.slice(0,3).join(' '));
  return expandDeck(deck,cards);
}

const hiddenCard={name:'Face-down card',type:'Hidden',desc:'',card_images:[]};
const zones=['hand','monsters','spells','field','grave','banished','extra','deck'];
const sideKeys=new Set(['side','controller','owner','priority','viewer','targetSide','directSide']);
function orient(value,seat){
  if(!value||typeof value!=='object'||!seat)return value;
  if(Array.isArray(value))return value.map(v=>orient(v,seat));
  return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,
    sideKeys.has(key)&&(v===0||v===1)?1-v:key==='card'?v:orient(v,seat)]));
}
// Native narration is written for Solo and can mention private cards. Build
// public events from the typed notices instead of forwarding its text.
function eventFor(entry,seat){
  const {id,turn,phase,side,kind,uids=[],lifeNotice,chainNotice,battleNotice,coinNotice}=entry;
  const who=side===seat?'You':'Rival';
  const out={id,turn,phase,side,kind,uids};
  if(lifeNotice){
    out.lifeNotice={...lifeNotice,source:''};
    out.message=who+' · '+(lifeNotice.delta>0?'+':'')+lifeNotice.delta+' LP';
  }else if(chainNotice){
    const {card,stage,link,total,chainId,side}=chainNotice;
    out.chainNotice={card,stage,link,total,chainId,side};
    out.message=stage==='complete'?'Chain complete.':'Link '+link+' · '+(card?.name||'Effect')+' · '+({add:'activated',resolving:'resolving',resolved:'resolved',negated:'negated'}[stage]||stage);
  }else if(battleNotice){
    out.battleNotice=battleNotice;
    out.message=battleNotice.attacker.card.name+' vs '+(battleNotice.defender?.card.name||'direct attack');
  }else if(coinNotice){
    out.coinNotice={results:coinNotice.results,called:coinNotice.called};
    out.message='Coin toss · '+coinNotice.results.join(', ');
  }else{
    const label={summon:'Summon',set:'Card set',draw:'Draw',position:'Position changed',discard:'Discard',
      leave:'Card moved',target:'Target selected',response:'Pass',attack:'Attack declared',cost:'Cost paid',
      phase:'Turn '+turn+' · '+(native.PHASE_LABELS[phase]||phase),reveal:'Reveal',victory:'Duel finished'}[kind];
    if(!label)return null;
    out.message=who+' · '+label;
  }
  return orient(out,seat);
}

export function seatView(state,seat,revision){
  const local=state.actions[seat],theirs=state.actions[1-seat];
  const choice=state.choice?.side===seat&&local.length?state.choice:null;
  const reveals=state.reveals?.[0]?.viewer===seat?[state.reveals[0]]:[];
  const visible=new Set(reveals.flatMap(r=>r.cards.map(c=>c.uid)));
  const selectable=new Set(local.map(a=>a.target).filter(Boolean));
  const hidden=new Set();
  const players=[seat,1-seat].map((side,i)=>{
    const p=state.players[side],result={lp:p.lp,name:i?'Rival':'You'};
    for(const zone of zones){
      const mask=c=>{
        if(!c)return null;
        const known=zone==='hand'&&choice&&selectable.has(c.uid)&&state.aiMemory?.[seat]?.known?.[c.uid]?.card?.id===c.card.id;
        if(known)visible.add(c.uid);
        const show=zone==='deck'?(!i&&selectable.has(c.uid)||visible.has(c.uid)):
          !i||zone==='grave'||visible.has(c.uid)||c.public||zone!=='hand'&&c.faceUp;
        if(show)return orient(c,seat);
        hidden.add(c.uid);
        return {uid:c.uid,controller:i,owner:i,card:hiddenCard,faceUp:false,position:c.position,hidden:true};
      };
      result[zone]=zone==='field'?mask(p.field):p[zone].map(mask);
    }
    return result;
  });
  const actions=local.map(a=>orient(hidden.has(a.target)?{...a,label:'Face-down card'}:a,seat));
  const pick=choice?orient({...choice,options:[]},seat):null;
  if(pick)pick.options=actions;
  const log=state.log.slice(-100).map(e=>eventFor(e,seat)).filter(Boolean);
  const winner=state.winner;
  return {version:2,peer:true,revision,format:state.format,runtimeId:state.runtimeId,serial:state.serial,
    players,active:state.active^seat,winner:typeof winner==='number'?winner^seat:winner,
    phase:state.phase,turn:state.turn,battleStep:state.battleStep,normalSummons:[state.normalSummons[seat],state.normalSummons[1-seat]],
    actions:[actions,theirs.length?[{type:'WAIT'}]:[]],choice:pick,window:local.length?orient(state.window,seat):null,
    reveals:orient(reveals,seat),revealedUIDs:[...visible],pending:orient(state.pending,seat),
    chain:orient(state.chain,seat),lastChain:orient(state.lastChain,seat),visualAction:orient(state.visualAction,seat),
    log,lastEvent:log.at(-1)||null};
}

export async function hostGame(decks,cards,format,engine=native){
  const seed=freshSeed();
  let state=await engine.createMatch(decks.map((d,i)=>({...readPeerDeck(d,cards,format),name:'Duelist '+(i+1)})),
    {seed,first:deriveSeed(seed,'first-player')%2,lp:8000,cards,rulesVersion:format==='edison'?4:3});
  let revision=0;
  function advance(seat,move){
    if(!state||state.winner!==null||![0,1].includes(seat)||move?.revision!==revision)return false;
    const legal=()=>state.actions[seat];
    const apply=a=>{state=engine.applyAction(state,a,seat);};
    if(move.kind==='surrender')apply({type:'SURRENDER'});
    else if(move.kind==='order'){
      const entries=state.choice?.side===seat&&state.choice.ordering?.cards,order=move.order;
      if(!entries||!legal().length||!Array.isArray(order)||entries.length!==order.length||
        new Set(order).size!==entries.length||!entries.every(c=>order.includes(c.index)))return false;
      const reset=legal().find(a=>a.reset);if(reset)apply(reset);
      for(const index of order)apply(legal().find(a=>a.orderIndex===index));
      apply(legal().find(a=>a.finish));
    }else if(move.kind==='action'){
      const action=legal().find(a=>a.id===move.id);
      if(!action||typeof move.id!=='string')return false;
      apply(action);
    }else return false;
    revision++;
    return true;
  }
  return {advance,view:seat=>seatView(state,seat,revision),finished:()=>state?.winner!==null,
    destroy(){if(state)engine.destroyMatch(state);state=null;}};
}
