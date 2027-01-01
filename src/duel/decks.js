import {EDISON, EDISON_END, edisonStatus, maxCopies} from './edison.js';
import { createDeck, normalizeCard, cardCopyName, isExtra } from '../core.js';
import {cardIndex,nativeCode,withArt} from './card-identity.js';
import {summonable,starter,tuner,copies,fusionNames,extraRoute,ritualPair} from './routes.js';
import { ERA_END, support, supportedPool, isMonster } from './catalog.js';
import {matchesMonsterFilters,matchesSpellTrapType} from '../card-filters.js';
import {validReleaseDate} from '../era.js';
import {freshSeed,seededRandom,shuffled} from './random.js';
export {seededRandom} from './random.js';
export const deckSize=value=>Number.isInteger(Number(value))&&Number(value)>=30&&Number(value)<=60?Number(value):40;

export const defaultSide = () => ({ source: 'cards', deckId: '', cutoff: ERA_END, race: '', attribute: '', subtype: '', mechanic:'', spellTrapType:'', spells: true, traps: true, set: '', size:40, supplement:false, mode:'balanced',resize:false });
export function poolFor(cards, settings) {
  const cutoff = /^\d{4}-\d\d-\d\d$/.test(settings.cutoff || '') && settings.cutoff <= ERA_END ? settings.cutoff : ERA_END;
  return supportedPool(cards).filter(card => maxCopies(card,settings)>0 && card.tcgDate <= cutoff && (isMonster(card)?matchesMonsterFilters(card,settings):matchesSpellTrapType(card,settings.spellTrapType)) && (settings.spells || card.type !== 'Spell Card') && (settings.traps || card.type !== 'Trap Card'));
}
export const setLabel=set=>`${set.name}${validReleaseDate(set.date)?' ('+set.date.slice(0,4)+')':''}`;
export function validateDuelDeck(deck, cards, settings = defaultSide(), {min=40,max=60}={}) {
  if (!deck?.sections) return ['Choose a saved deck or create one.'];
  const issues = [], index = cardIndex(cards), allowed = new Set(poolFor(cards, settings).map(c => c.id));
  const edison=settings.format===EDISON;
  if(edison&&min)min=Math.max(min,40);
  const total = deck.sections.main.reduce((n, e) => n + e.quantity, 0);
  if (total < min || total > max) issues.push(`Main Deck needs ${min}–${max} cards (currently ${total}).`);
  const copies = new Map();
  for (const [section, entries] of Object.entries(deck.sections)) {
    for (const entry of entries) {
      const card=index.get(nativeCode(entry.card.id)) || entry.card;
      const name = cardCopyName(card), quantity = entry.quantity, limit=maxCopies(card,settings);
      if(!limit)issues.push(card.name+' · '+edisonStatus(card));
      copies.set(name, (copies.get(name) || 0) + quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || limit && copies.get(name) > limit) issues.push(`${name}: maximum ${limit} copies across Main, Extra and Side, including same-name variants.`);
    }
    if (section === 'side' && !edison) continue;
    if (section === 'side' && entries.reduce((n,e)=>n+e.quantity,0)>15) issues.push('Side Deck exceeds 15 cards.');
    if (section === 'extra' && entries.reduce((n,e) => n+e.quantity,0)>15) issues.push('Extra Deck exceeds 15 cards.');
    for (const entry of entries) {
      const card = index.get(nativeCode(entry.card.id));
      if (edison&&!maxCopies(card||entry.card,settings)) continue;
      if (!card || !support(card).ok) issues.push(`${entry.card.name}: ${card ? support(card).reason : 'not in the loaded archive'}.`);
      else if (section!=='side' && !allowed.has(card.id)) issues.push(`${card.name}: excluded by this duelist’s filters.`);
      if (card && section!=='side' && (isExtra(card) !== (section === 'extra'))) issues.push(`${card.name}: wrong deck section.`);
    }
  }
  return [...new Set(issues)];
}
const sizeFor=settings=>Math.max(settings.format===EDISON?40:30,deckSize(settings.size));
export function generationProblem(pool,size=40,mode='balanced',settings) {
  const capacity=cards=>[...new Map(cards.map(c=>[cardCopyName(c),maxCopies(c,settings)])).values()].reduce((n,c)=>n+c,0);
  const main = pool.filter(c => !isExtra(c));
  const low = main.filter(c => isMonster(c) && c.level <= 4 && !/Ritual/.test(c.type) && !/Must (?:first )?be Special Summoned|Cannot be Normal Summoned\/Set/i.test(c.desc||''));
  if (capacity(main) < size) return `These filters leave fewer than ${size} available card copies. Broaden them or choose another set.`;
  if (mode!=='random'&&capacity(low) < Math.ceil(size*.4)) return `These filters need at least ${Math.ceil(size*.4)} copies of Level 4 or lower monsters for a playable random deck.`;
  return '';
}
export function eligibleSets(cards, sets, settings) {
  const pool = poolFor(cards, settings);
  return sets.filter(set => set.date && (settings.format!==EDISON||set.date<=EDISON_END&&!/^Duel Terminal/.test(set.name)) && set.date <= (settings.cutoff || ERA_END)).map(set => {
    const remaining = pool.filter(card => card.setNames?.includes(set.name));
    return { ...set, remaining, problem: generationProblem(settings.supplement?pool:remaining,sizeFor(settings),settings.mode,settings) };
  }).filter(set => set.remaining.length).sort((a,b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
export function generateDeck(cards, settings = defaultSide(), sets = [], seed = freshSeed()) {
  const random = seededRandom(seed);
  let pool = poolFor(cards, settings), preferred=null,label = 'Random cards';
  const fallback=pool,size=sizeFor(settings);
  if (settings.source === 'set') {
    const available = eligibleSets(cards, sets, settings).filter(set => !set.problem && (!settings.set || settings.set === set.name));
    if (!available.length) throw new Error('No released set has enough supported cards under these filters. Choose another set or broaden the filters.');
    const set = available[Math.floor(random() * available.length)];
    pool = settings.supplement?fallback:set.remaining;preferred=set.remaining;label = set.name;
  }
  const sizeProblem=generationProblem(pool,size,settings.mode,settings);
  if(sizeProblem)throw new Error(sizeProblem);
  const deck=createDeck(label.slice(0,60));
  deck.releaseYear=Number(settings.cutoff.slice(0,4));
  const main=[],counts=new Map(),fromSet=new Set(preferred?.map(c=>c.id));
  const eligible=pool.filter(c=>!isExtra(c));
  const available=c=>(counts.get(cardCopyName(c))||0)<maxCopies(c,settings);
  function take(c){
    if(!c||main.length>=size||!available(c))return false;
    const key=cardCopyName(c);
    counts.set(key,(counts.get(key)||0)+1);
    main.push(c);
    return true;
  }
  function fill(list,n){
    const options=shuffled(list,random);
    if(preferred)options.sort((a,b)=>Number(fromSet.has(b.id))-Number(fromSet.has(a.id)));
    for(let round=0;round<3&&n>0;round++)for(const c of options){
      if(!n||main.length===size)return;
      if(take(c))n--;
    }
  }
  const byName=new Map(eligible.map(c=>[c.name,c]));
  const balanced=settings.mode!=='random';
  if(balanced){
    // Reserve the entire package up front. The final Extra pass checks
    // every recipe again against the actual Main, including duplicates.
    const polymer=byName.get('Polymerization');
    const fusion=polymer&&shuffled(pool.filter(c=>c.type==='Fusion Monster'),random).find(c=>{
      const names=fusionNames(c);
      return names.length&&names.every(n=>byName.has(n)&&summonable(byName.get(n)));
    });
    if(fusion&&random()<.45){
      for(const name of fusionNames(fusion))take(byName.get(name));
      take(polymer);
    }
    if(random()<.18){
      const spells=eligible.filter(c=>c.race==='Ritual');
      for(const c of shuffled(eligible.filter(c=>/Ritual/.test(c.type)),random)){
        const spell=spells.find(s=>ritualPair(c,s));
        if(spell){take(c);take(spell);break;}
      }
    }
    const low=eligible.filter(starter);
    if(pool.some(c=>c.type==='Synchro Monster'))fill(low.filter(tuner),Math.ceil(size*.075));
    const starters=low.filter(c=>c.atk>=1500||c.def>=1800||/Special Summon|add .*hand|draw .*card/i.test(c.desc));
    fill(starters,Math.floor(size*.23));
    fill(low,Math.round(size*.5)-main.filter(starter).length);
    fill(eligible.filter(c=>summonable(c)&&c.level>4),Math.round(size*.08));
    for(const [type,ratio] of [['Spell Card',.26],['Trap Card',.16]]){
      const options=eligible.filter(c=>c.type===type&&c.name!=='Polymerization'&&c.race!=='Ritual'&&!/"[^"]+"/.test(c.desc));
      fill(options.filter(c=>/negate|destroy|draw \d|return .*hand|banish/i.test(c.desc)),Math.round(size*ratio*.6));
      fill(options,Math.round(size*ratio)-main.filter(c=>c.type===type).length);
    }
    fill(eligible.filter(c=>summonable(c)||!isMonster(c)&&c.race!=='Ritual'&&c.name!=='Polymerization'),size-main.length);
  }
  if(main.length<size)fill(eligible,size-main.length);
  if(main.length!==size)throw Error('Not enough card copies under these filters.');
  for(const card of main){
    const entry=deck.sections.main.find(e=>e.card.id===card.id);
    if(entry)entry.quantity++;
    else deck.sections.main.push({card:normalizeCard(card),quantity:1});
  }
  const routes=shuffled(pool.filter(isExtra),random).filter(c=>extraRoute(c,main));
  routes.sort((a,b)=>Number(b.type==='Fusion Monster')-Number(a.type==='Fusion Monster'));
  for(const c of routes){
    if(deck.sections.extra.length>=15)break;
    if(!available(c))continue;
    counts.set(cardCopyName(c),(counts.get(cardCopyName(c))||0)+1);
    deck.sections.extra.push({card:normalizeCard(c),quantity:1});
  }
  return deck;
}
export function prepareAIDeck(saved,cards,settings,seed=freshSeed()) {
  const exact=settings.source==='saved'&&settings.resize!==true;
  const issues=validateDuelDeck(saved,cards,settings,{min:exact?30:0,max:60});
  if(issues.length)throw new Error(issues.join(' '));
  const deck=structuredClone(saved);
  if(exact)return deck;
  const random=seededRandom(seed),size=sizeFor(settings),index=cardIndex(cards);
  const live=c=>index.get(nativeCode(c.id))||c;
  const extra=copies(deck.sections.extra).map(live);
  let main=copies(deck.sections.main).map(live);
  if(main.length>size){
    const locked=new Set([...main,...extra].flatMap(c=>[...(c.desc||'').matchAll(/"([^"]+)"/g)].map(m=>m[1])));
    const score=c=>Number(starter(c))*2+Number(!!c.archetype)*4+Number(tuner(c))*3+Number(/add .*hand|Special Summon/i.test(c.desc));
    const candidates=shuffled(main,random).sort((a,b)=>score(a)-score(b));
    for(const c of candidates){
      if(main.length<=size)break;
      if((locked.has(c.name)||c.race==='Ritual'||/Ritual/.test(c.type))&&main.filter(m=>m.id===c.id).length===1)continue;
      const next=main.slice();next.splice(next.indexOf(c),1);
      if(extra.every(c=>extraRoute(c,next)))main=next;
    }
    if(main.length>size)throw Error('Cannot verify all material and enabler requirements at this size. Use the exact saved deck or choose a larger size.');
  }
  const pool=poolFor(cards,settings).filter(c=>!isExtra(c));
  const counts=new Map();
  for(const c of [...main,...extra,...copies(deck.sections.side).map(live)])counts.set(cardCopyName(c),(counts.get(cardCopyName(c))||0)+1);
  while(main.length<size){
    const options=pool.filter(c=>(counts.get(cardCopyName(c))||0)<maxCopies(c,settings));
    if(!options.length)throw Error(`These filters cannot fill an AI deck of ${size} cards within the copy limits.`);
    const related=options.filter(c=>main.some(m=>m.id===c.id||c.archetype&&m.archetype===c.archetype));
    const list=related.length?related:options;
    const c=list[random.int(list.length)];
    main.push(c);
    counts.set(cardCopyName(c),(counts.get(cardCopyName(c))||0)+1);
  }
  deck.sections.main=[];
  for(const card of main){
    const entry=deck.sections.main.find(e=>e.card.id===card.id);
    if(entry)entry.quantity++;
    else deck.sections.main.push({card:normalizeCard(card),quantity:1});
  }
  return deck;
}
export function expandDeck(deck, cards) {
  const index = cardIndex(cards);
  return Object.fromEntries(['main','extra'].map(section => [section, deck.sections[section].flatMap(entry => Array.from({length:entry.quantity},()=> normalizeCard(withArt(index.get(nativeCode(entry.card.id)) || entry.card,entry.card.card_images?.[0]?.id))))]));
}

export async function loadSets({ fetchImpl = fetch, storage = globalThis.localStorage, now = Date.now(), force = false } = {}) {
  // A previous era's otherwise-fresh cache must not hide newly unlocked sets.
  const key = `duel-atlas.sets.v3.${ERA_END}`; let cached;
  try { cached = JSON.parse(storage?.getItem(key) || 'null'); } catch { /* optional cache */ }
  const valid = value => Array.isArray(value) && value.every(set => typeof set.name === 'string' && validReleaseDate(set.date));
  if (!force && cached && valid(cached.sets) && now-cached.time<86400000) return {sets:cached.sets,offline:false};
  try {
    const response = await fetchImpl('https://db.ygoprodeck.com/api/v7/cardsets.php', {signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error('Set request failed.');
    const raw = await response.json(); if (!Array.isArray(raw)) throw new Error('Invalid set list.');
    const sets = raw.filter(set => validReleaseDate(set.tcg_date) && set.tcg_date<=ERA_END).map(set => ({name:set.set_name,date:set.tcg_date}));
    if (!valid(sets) || !sets.length) throw new Error('No dated sets returned.');
    try { storage?.setItem(key,JSON.stringify({sets,time:now})); } catch { /* session still works */ }
    return {sets,offline:false};
  } catch (error) {
    if (cached && valid(cached.sets) && cached.sets.length) return {sets:cached.sets,offline:true};
    throw new Error('Set dates could not load. Retry, or use Random cards / Saved deck.', {cause:error});
  }
}
