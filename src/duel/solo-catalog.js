import {normalizeCard} from '../core.js';
import {ERA_END,support} from './catalog.js';
import {coveredCodes} from './card-identity.js';
import {digest} from './verify.js';

function unpack(row,sets){
  const [id,name,type,desc,race,attribute,level,atk,def,archetype,hasEffect,tcgDate,ocgDate,art,setIds,frameType,humanReadableCardType]=row;
  const fields=Object.fromEntries(Object.entries({id,name,type,desc,race,attribute,level,atk,def,archetype,hasEffect,tcgDate,ocgDate,frameType,humanReadableCardType}).filter(([,v])=>v!==null));
  const card=normalizeCard({...fields,setNames:setIds.map(i=>sets[i][0])});
  card.card_images=art.map(id=>({id,image_url:'https://images.ygoprodeck.com/images/cards/'+id+'.jpg',image_url_small:'https://images.ygoprodeck.com/images/cards_small/'+id+'.jpg'}));
  return card;
}
export async function loadSoloCatalog(fetchImpl=fetch){
  const get=async path=>{
    const response=await fetchImpl(new URL('../../assets/solo/'+path,import.meta.url));
    if(!response.ok)throw Error('Solo data is unavailable. Reconnect to repair the offline pack.');
    return response;
  };
  const meta=await (await get('catalog.json')).json();
  if(meta.version!==1||meta.eraEnd!==ERA_END)throw Error('Incompatible Solo catalog.');
  const rows=await Promise.all(meta.files.map(async file=>{
    const bytes=await (await get(file.path)).arrayBuffer();
    if(await digest(bytes)!==file.sha256)throw Error('Damaged Solo catalog. Refresh the offline pack.');
    return JSON.parse(new TextDecoder().decode(bytes));
  }));
  const cards=rows.flat().map(row=>unpack(row,meta.sets));
  if(new Set(cards.map(c=>c.id)).size!==meta.count||cards.some(c=>!coveredCodes.has(c.id)||!support(c).ok))throw Error('Unexpected Solo coverage.');
  return {cards,sets:meta.sets.map(([name,date])=>({name,date})),date:meta.date};
}

// The live archive can change artwork or lose a date without changing the
// cards available to an installed rules revision.
export function reconcilePool(snapshot,archive){
  const current=new Map(archive.map(c=>[c.id,c]));
  return snapshot.map(card=>{
    const live=current.get(card.id);
    if(!live||live.tcgDate!==card.tcgDate||live.name!==card.name||live.type!==card.type)
      return {...card,releaseNote:'Archive metadata differs. Using the pinned Solo record.'};
    return {...card,card_images:live.card_images?.length?live.card_images:card.card_images,releaseNote:live.releaseNote};
  });
}
