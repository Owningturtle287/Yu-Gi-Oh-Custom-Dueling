import {poolIds,limits} from './edison-data.js';
import {nativeCode} from './card-identity.js';
import {normalizeCard,cardCopyName,deckCopyCount} from '../core.js';
export const FORMAT_KEY='duel-atlas.format.v1';
export const EDISON='edison';
export const EDISON_END='2010-04-24';
const copies=new Map(poolIds.map(id=>[id,3]));
limits.forEach((codes,n)=>codes.forEach(code=>copies.set(code,n)));
export const edisonLimit=card=>copies.get(nativeCode(card.id))??0;
export const edisonStatus=card=>['Forbidden','Limited · 1','Semi-limited · 2','Unlimited · 3'][copies.get(nativeCode(card.id))]||'Outside Edison';
export const maxCopies=(card,settings)=>settings?.format===EDISON?edisonLimit(card):3;
export function restriction(deck,card){
  const limit=edisonLimit(card);
  if(!limit)return card.name+' · '+edisonStatus(card);
  if(deckCopyCount(deck,card)>=limit)return cardCopyName(card)+' · Maximum '+limit+' across Main, Extra and Side.';
  return '';
}
export function edisonWarnings(deck){
  const seen=new Set(),out=[];
  for(const {card} of Object.values(deck.sections).flat()){
    const name=cardCopyName(card);
    if(seen.has(name))continue;
    seen.add(name);
    if(!edisonLimit(card)||deckCopyCount(deck,card)>edisonLimit(card))out.push(restriction(deck,card));
  }
  return out;
}

// Earlier North American promos are missing from the API's first-print
// timestamps. Year-end bounds are for filtering only. Show years in readers.
const promos={
  13893596:[2008,'JUMP-EN025'],71564252:[2008,'YG02-EN001'],
  31038159:[2009,'JUMP-EN034'],7634581:[2009,'JUMP-EN035'],60417395:[2009,'JUMP-EN036']
};
const additional=[
  [60417395,'Darkness Neosphere','Fiend','DARK',10,4000,4000,'Cannot be Normal Summoned or Set. When an opponent declares an attack, send one Fiend from your hand and one from your field to the Graveyard to Special Summon this card. It cannot be destroyed by battle. Once each turn you may return all your face-up Traps to your hand.'],
  [31038159,'Genesis Dragon','Dragon','LIGHT',6,2200,1800,'Once per turn, send a Dragon from your hand to the Graveyard to recover a Dragon from your Graveyard. When sent from the field to the Graveyard, you may shuffle all your Dragons in the Graveyard into your Deck.'],
  [7634581,'Orichalcos Shunoros','Machine','DARK',10,-1,0,'Cannot be Normal Summoned or Set. When your Normal Monster is destroyed by battle, you may Special Summon this card from your hand. It gains 1000 ATK per opposing monster. Level 4 face-up Normal Monsters cannot be destroyed by card effects.']
].map(([id,name,race,attribute,level,atk,def,desc])=>normalizeCard({id,name,type:'Effect Monster',frameType:'effect',hasEffect:true,desc,race,attribute,level,atk,def,setNames:['Shonen Jump Promotional Cards'],card_images:[{id,image_url:'https://images.ygoprodeck.com/images/cards/'+id+'.jpg',image_url_small:'https://images.ygoprodeck.com/images/cards_small/'+id+'.jpg'}]}));

// Rules summaries for the historical script overrides in edison-rules.js.
export const originalEffects={
  26202165:'When sent from the field to the Graveyard, add a monster with 1500 or less ATK from your Deck to your hand. You can use it this turn.',
  7391448:'1 Tuner + 1 or more non-Tuners\nAfter this card destroys a monster in battle and sends it to the Graveyard, you can Special Summon that monster to your field in face-up Defense Position.',
  50321796:'1 Tuner + 1 or more non-Tuners\nDiscard one or more cards to the Graveyard and target that many cards on either field. Return them to the hand. You can use this effect repeatedly.',
  87910978:'Pay 800 LP and target a face-up opposing monster. Take control of it until the End Phase.',
  14878871:'Send this card you control to the Graveyard to Special Summon two Level 3 or lower Beasts from your Deck. Their effects remain active. Destroy them during the End Phase.',
  88264978:'Banish a face-up Dragon you control to Special Summon this card from your hand. Once per turn per copy, Special Summon a Dragon other than Red-Eyes Darkness Metal Dragon from your hand or Graveyard.',
  71645242:'When a monster is Normal or Special Summoned outside this effect, halve its ATK and give its controller’s opponent a Rose Token (DARK Plant, Level 2, 800 ATK and DEF) in Attack Position. If it is flipped face-down and stays on the field, still create the Token. You can target a monster in your Graveyard whose ATK equals the combined ATK of all face-up Plants on the field. Destroy this card and those Plants to Special Summon that target.',
  21502796:'FLIP: You may target a card on the field and destroy it. Then send the top 3 cards of your Deck to the Graveyard, even if you destroyed nothing.',
  12538374:'During your Standby Phase you may Special Summon this card from your Graveyard if you have no Spell or Trap Cards and no face-up Treeborn Frog. Those conditions must still hold at resolution. You can try again if it returns to the Graveyard.',
  95727991:'Tribute one monster you control to inflict damage equal to half its ATK. You can use this effect repeatedly.',
  16226786:'FLIP: Target and destroy an opposing monster. When sent from your hand to the Graveyard, target a Flip Effect Monster in your Graveyard other than this copy and return it to your hand.',
  77565204:'When this card resolves, reveal a Fusion Monster in your Extra Deck and send its listed Fusion Materials from the Deck to the Graveyard. Fusion Summon that monster during your second Standby Phase. Destroy it if this card leaves the field. Destroy this card if the monster is destroyed.',
  47355498:'Gravekeeper’s monsters gain 500 ATK and DEF. Cards cannot be banished from either Graveyard. Negate effects that target cards in the Graveyard.',
  20932152:'Send a monster from your hand to the Graveyard to Special Summon this card from your hand by an Ignition Effect. You can substitute it for a named Synchron Tuner. Use it only for a Synchro Monster that lists a Synchron Tuner.',
  89312388:'Once per turn, reveal a Fusion Monster in your Extra Deck and send a specifically named material from your Deck to the Graveyard. This card takes that name until the End Phase. These steps happen at resolution.'
};
export function edisonCatalog(base){
  const index=new Map([...base,...additional].map(c=>[nativeCode(c.id),c]));
  return poolIds.map(id=>{
    const card=index.get(id);
    if(!card)throw Error('Missing Edison card '+id);
    const promo=promos[id],desc=originalEffects[id];
    return {...card,...(desc?{desc}:{}),...(promo?{tcgDate:promo[0]+'-12-31',releaseNote:promo[1]+' · '+promo[0]}:{})};
  });
}
