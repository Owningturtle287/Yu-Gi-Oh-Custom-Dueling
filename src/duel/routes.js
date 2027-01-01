import {isExtra,cardCopyName} from '../core.js';
import {isMonster} from './catalog.js';

export const summonable=c=>isMonster(c)&&!isExtra(c)&&!/Ritual/.test(c.type)&&
  !/Must (?:first )?be Special Summoned|Cannot be Normal Summoned\/Set/i.test(c.desc||'');
export const starter=c=>summonable(c)&&c.level>0&&c.level<=4;
export const tuner=c=>/Tuner/.test(c.type);
export const copies=entries=>entries.flatMap(e=>Array(e.quantity).fill(e.card));
const materialsLine=c=>(c.desc||'').split(/\r?\n/)[0].trim();

// Conservative by design. Don't count partial quotes in a contact Fusion,
// an archetype requirement or a replacement effect as an exact recipe.
export function fusionNames(c){
  const line=materialsLine(c);
  if(c.type!=='Fusion Monster'||!/^"[^"]+"(?: \+ "[^"]+")+$/.test(line)||
     /cannot be Fusion Summoned|Must (?:first )?be Special Summoned/i.test(c.desc))return [];
  return [...line.matchAll(/"([^"]+)"/g)].map(m=>m[1]);
}
export function fusionRoute(c,main){
  const names=fusionNames(c);
  if(!names.length||!main.some(card=>card.name==='Polymerization'))return false;
  const available=main.filter(isMonster).map(cardCopyName);
  for(const name of names){
    const i=available.indexOf(name);
    if(i<0)return false;
    available.splice(i,1);
  }
  return true;
}
export function synchroRoute(c,main){
  if(c.type!=='Synchro Monster')return false;
  const match=materialsLine(c).match(/^(1 Tuner|"([^"]+)") \+ 1(?:\+| or more) non-Tuner monsters?$/);
  if(!match)return false;
  const pool=main.filter(m=>summonable(m)&&m.level<=6&&!/cannot be used as (?:a )?Synchro Material/i.test(m.desc));
  // Keep the minimum number of bodies for each sum. Five Monster Zones
  // leave at most four non-Tuners. Each physical copy is visited once.
  const sums=new Map([[0,0]]);
  for(const m of pool.filter(m=>!tuner(m)))for(const [sum,n] of [...sums]){
    if(n<4&&sum+m.level<c.level)sums.set(sum+m.level,Math.min(n+1,sums.get(sum+m.level)??5));
  }
  return pool.some(t=>tuner(t)&&(!match[2]||t.name===match[2])&&t.level<c.level&&sums.has(c.level-t.level));
}
export const extraRoute=(c,main)=>fusionRoute(c,main)||synchroRoute(c,main);
export function ritualPair(monster,spell){
  return /Ritual/.test(monster.type)&&spell.type==='Spell Card'&&spell.race==='Ritual'&&
    spell.desc?.includes('"'+monster.name+'"')&&monster.desc?.includes('"'+spell.name+'"');
}
