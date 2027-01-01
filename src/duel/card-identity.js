import {ART_CODES,LIMIT_NAMES} from './card-codes.js';
import {NATIVE_CARD_IDS} from './rules-manifest.js';

export const nativeCode=id=>ART_CODES[id]??id;
export const coveredCodes=new Set([...NATIVE_CARD_IDS].map(nativeCode));
export const limitName=card=>LIMIT_NAMES[nativeCode(card.id)];
// Only the archive may supply new artwork associations. A deck backup cannot
// assert that an arbitrary card is a different card by changing its artwork.
export function archiveCode(card){
  const code=nativeCode(card.id);
  if(coveredCodes.has(code)||!card.card_images?.some(i=>i.id===card.id))return code;
  const matches=new Set((card.card_images||[]).map(i=>nativeCode(i.id)).filter(id=>coveredCodes.has(id)));
  return matches.size===1?[...matches][0]:code;
}
export function cardIndex(cards){
  const index=new Map(cards.map(card=>[nativeCode(card.id),card]));
  for(const card of cards)for(const image of card.card_images||[]){
    if(Number.isSafeInteger(image.id)&&!index.has(image.id))index.set(image.id,card);
  }
  return index;
}
export function withArt(card,id){
  const image=card.card_images?.find(img=>img.id===id);
  return image?{...card,card_images:[image]}:card;
}
// Pinned 2010 fixture (2ba2ca84…) and Starter Deck: Yugi in the TCG
// set snapshot both attest to the same date. Never infer dates from names.
export function reconcileDate(card){
  if(card.id===4031928&&!card.tcgDate){
    card.tcgDate='2002-03-29';
    card.releaseNote='TCG date restored from Starter Deck: Yugi (pinned release data).';
  }
  return card;
}
