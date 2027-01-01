import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';
import {generateDeck,defaultSide,validateDuelDeck} from '../src/duel/decks.js';
import {extraRoute,copies,starter} from '../src/duel/routes.js';
import {seededRandom,shuffled,deriveSeed} from '../src/duel/random.js';

const {cards,sets}=await loadSoloCatalog(async url=>new Response(await readFile(url)));
const seeds=Number(process.env.SEEDS||1000);
assert.ok(Number.isInteger(seeds)&&seeds>0);
for(const mode of ['balanced','random']){
  const summary={mode,seeds,extra:0,noStarterInFive:0,noExtra:0};
  for(let seed=1;seed<=seeds;seed++){
    const settings={...defaultSide(),mode,size:[30,40,60][seed%3]};
    const deck=generateDeck(cards,settings,sets,seed);
    assert.deepEqual(validateDuelDeck(deck,cards,settings,{min:30}),[],mode+' seed '+seed);
    const main=copies(deck.sections.main);
    assert.equal(main.length,settings.size);
    const opening=shuffled(main,seededRandom(deriveSeed(seed,'opening-0'))).slice(-5);
    if(!opening.some(starter))summary.noStarterInFive++;
    if(!deck.sections.extra.length)summary.noExtra++;
    for(const {card} of deck.sections.extra){
      assert.ok(extraRoute(card,main),mode+' seed '+seed+' '+card.name);
      summary.extra++;
    }
  }
  console.log(JSON.stringify(summary));
}
