import {deviceId} from './verify.js';
import {edisonLimit} from './edison.js';
import {cardIndex,coveredCodes,nativeCode,withArt} from './card-identity.js';
import {cardCopyName,isExtra,normalizeCard} from '../core.js';
import {normalizeSoloConfig} from './config.js';
import {DUEL_SAVES_KEY,validDuelEntry} from './saves.js';
export const RECOVERY_PREFIX='duel-atlas.recovery.v1.';
export function readRecoveries(storage){
  const entries=[];let rejected=0;
  try{for(let i=0;i<(storage?.length||0);i++){const key=storage.key(i);if(!key?.startsWith(RECOVERY_PREFIX))continue;try{const entry=JSON.parse(storage.getItem(key));if(validDuelEntry(entry)&&key===RECOVERY_PREFIX+entry.id)entries.push(entry);else rejected++;}catch{rejected++;}}return {entries:entries.sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)),rejected,error:null};}
  catch{return {entries:[],rejected,error:'Interrupted duels could not be read. Existing data was preserved.'};}
}
export function writeRecovery(storage,entry){
  if(!storage)throw Error('Browser storage is unavailable.');
  const key=RECOVERY_PREFIX+entry.id,raw=storage.getItem(key);
  if(raw){let previous;try{previous=JSON.parse(raw);}catch{throw Error('The recovery checkpoint is damaged and was preserved.');}if(previous?.id!==entry.id||previous.replay?.version!==1)throw Error('The recovery checkpoint is damaged and was preserved.');}
  storage.setItem(key,JSON.stringify(entry));
}
export const removeRecovery=(storage,id)=>{if(id)storage?.removeItem(RECOVERY_PREFIX+id);};
export function exportDuelRecovery(storage){
  const data={savedDuels:storage.getItem(DUEL_SAVES_KEY),interruptedDuels:{}};
  for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(RECOVERY_PREFIX))data.interruptedDuels[key]=storage.getItem(key);}return JSON.stringify(data,null,2);
}

// Read the original raw-storage export as well as the versioned IDB export.
// Only matches made by the public Solo UI can be imported. Test-only initial
// boards and opening hands are never accepted as device backups.
export async function previewRecovery(text,{engine,cards,makeId=()=>deviceId()}){
  if(typeof text!=='string'||text.length>16000000)throw Error('Recovery backup exceeds 16 MB.');
  const data=JSON.parse(text),legacy=data?.version===undefined;
  if(!data||(!legacy&&data.version!==2))throw Error('Unsupported recovery backup version.');
  const saved=legacy?JSON.parse(data.savedDuels||'[]'):data.savedDuels;
  const interrupted=legacy?Object.values(data.interruptedDuels||{}).map(v=>JSON.parse(v)):data.interruptedDuels;
  if(!Array.isArray(saved)||!Array.isArray(interrupted)||saved.length>5||interrupted.length>12||!saved.length&&!interrupted.length)
    throw Error('Choose a Duel Atlas recovery backup with valid save slots.');
  const imported=[],catalog=cardIndex(cards);
  for(const [list,recovery] of [[saved,false],[interrupted,true]])for(const item of list){
    const replay=item?.replay,options=replay?.options;
    if(!validDuelEntry(item)||!options||!Number.isInteger(options.seed)||![0,1].includes(options.first)||
      ![4000,8000].includes(options.lp)||options.initialFields||options.openingHands||
      !Array.isArray(replay.history)||replay.history.some(h=>![0,1].includes(h?.side)||!Number.isInteger(h.index)||typeof h.type!=='string')||
      replay.history.length>10000||typeof replay.checkpoint!=='string'||
      !Array.isArray(replay.decks)||replay.decks.length!==2||!replay.rulesFingerprint)
      throw Error('Invalid saved duel. The current saves are unchanged.');
    const edison=options.rulesVersion===4;
    if(edison&&options.lp!==8000)throw Error('Edison requires 8,000 LP.');
    for(const deck of replay.decks){
      if(!Array.isArray(deck?.main)||deck.main.length<(edison?40:30)||deck.main.length>60||
        !Array.isArray(deck.extra)||deck.extra.length>15||
        [...deck.main,...deck.extra].some(c=>!Number.isSafeInteger(c?.id)||typeof c.name!=='string'||typeof c.type!=='string'))
        throw Error('Invalid deck in recovery backup.');
      const counts=new Map();
      deck.name=String(deck.name||'Imported deck').slice(0,100);
      for(const zone of ['main','extra'])deck[zone]=deck[zone].map(c=>{
        const id=nativeCode(c.id),card=catalog.get(id);
        if(!card||!coveredCodes.has(id)||isExtra(card)!==(zone==='extra'))throw Error('Unknown or misplaced card in recovery backup.');
        const name=cardCopyName(card),copies=(counts.get(name)||0)+1;
        if(copies>(edison?edisonLimit(card):3))throw Error('Invalid copy count in recovery backup.');
        counts.set(name,copies);
        // Restore trusted text, stats and art. Preserve the recorded native ID
        // for old matches that used a different artwork as the card code.
        const safe=normalizeCard(withArt(card,c.card_images?.[0]?.id));
        if((options.codeVersion??1)===1)safe.id=c.id;
        return safe;
      });
    }
    const state=await engine.restoreMatch(replay,{cards});
    try{
      if(state.winner!==null)throw Error('A completed duel cannot be resumed.');
      const entry={id:makeId(),name:String(item.name||'Imported duel').slice(0,140),savedAt:Date.now(),
        turn:state.turn,lp:state.players.map(p=>p.lp),replay:engine.exportMatch(state),config:normalizeSoloConfig(item.config)};
      imported.push({entry,recovery});
    }finally{engine.destroyMatch(state);}
  }
  return imported;
}
