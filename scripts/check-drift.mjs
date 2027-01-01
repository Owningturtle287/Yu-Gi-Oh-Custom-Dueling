// Reporting only. This job never updates pinned data or deploys a site.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {API_URL,validateCardResponse} from '../src/cards.js';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';
import {ERA_END,supportedPool} from '../src/duel/catalog.js';
import {cardReleaseDate} from '../src/era.js';

const {cards:pinned,date}=await loadSoloCatalog(async url=>new Response(await readFile(url)));
const report={date,eraEnd:ERA_END,pinned:pinned.length,checked:new Date().toISOString()};
await mkdir('audit-output',{recursive:true});
try{
  let bytes;
  if(process.env.DUEL_CARD_SNAPSHOT)bytes=await readFile(process.env.DUEL_CARD_SNAPSHOT);
  else{
    const response=await fetch(API_URL,{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error('Archive HTTP '+response.status);
    bytes=Buffer.from(await response.arrayBuffer());
  }
  report.sha256=createHash('sha256').update(bytes).digest('hex');
  const raw=JSON.parse(bytes),cards=validateCardResponse(raw);
  const live=new Map(cards.map((card,i)=>[card.id,{card,raw:raw.data[i]}]));
  const previous=new Set(pinned.map(c=>c.id));
  const pool=supportedPool(cards);
  report.archive=cards.length;
  report.supported=pool.length;
  report.added=pool.filter(c=>!previous.has(c.id)).map(c=>c.id);
  report.missing=[];report.changed=[];report.artAliases=[];report.restoredDates=[];
  for(const expected of pinned){
    const id=expected.id,match=live.get(id);
    if(!match){report.missing.push(id);continue;}
    if(match.raw.id!==id)report.artAliases.push({id,archive:match.raw.id});
    if(!cardReleaseDate(match.raw)&&match.card.tcgDate)report.restoredDates.push({id,date:match.card.tcgDate});
    const fields=['name','tcgDate','type','desc','level','atk','def','attribute','race'].filter(k=>(expected[k]??null)!==(match.card[k]??null));
    if(fields.length)report.changed.push({id,fields});
  }
  console.log('Archive',report.archive,'Solo',report.supported,'missing',report.missing.length,'added',report.added.length,'changed',report.changed.length);
  if(report.missing.length||report.added.length||report.changed.length||pool.length!==pinned.length)process.exitCode=1;
}catch(error){
  report.error=error.message;
  console.error(error.message);process.exitCode=1;
}finally{
  await writeFile('audit-output/drift.json',JSON.stringify(report,null,2)+'\n');
}
