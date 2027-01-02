import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { cards } from './fixtures.js';
import { STORAGE_KEY, createDeck, addCard, totals } from '../src/core.js';

function choose($,window,selector,value){
  const node=$(selector),group=node.matches('fieldset')?node:node.closest('fieldset');
  const input=[...group.querySelectorAll('input[type=radio]')].find(input=>input.value===value);
  assert.ok(input,selector+' has choice '+value);input.checked=true;input.dispatchEvent(new window.Event('change',{bubbles:true}));
}
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
async function boot(suffix, saved, fail = false, catalog = cards) {
  const window = new Window({ url: 'https://example.com/Yu-Gi-Oh-Custom-Dueling/' });
  window.document.write(html.replace(/<script[\s\S]*?<\/script>/g, ''));
  // These tests mock the online archive and deliberately withhold the Solo pack.
  window.localStorage.setItem('duel-atlas.format.v1','lab');
  if (saved) window.localStorage.setItem(STORAGE_KEY, saved);
  for (const key of ['window', 'document', 'localStorage', 'location', 'history', 'navigator', 'FormData', 'ResizeObserver', 'HTMLElement', 'URL', 'Blob']) Object.defineProperty(globalThis, key, { value: window[key], writable: true, configurable: true });
  globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  globalThis.fetch = async url => { if(String(url).includes('/assets/solo/'))return new Response(null,{status:404}); if (String(url).startsWith('file:')) return new Response(await readFile(new globalThis.URL(String(url)).pathname)); if (fail) throw new Error('Offline'); return { ok: true, json: async () => ({ data: catalog }) }; };
  if (!window.HTMLDialogElement.prototype.showModal) window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  if (!window.HTMLDialogElement.prototype.close) window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const app = await import(`../src/app.js?${suffix}`);
  await app.requestArchive();
  return { window, app, $: selector => window.document.querySelector(selector) };
}
test('home, archive detail, named deck, save/reopen, format, and export menus work', async () => {
  const { window, app, $ } = await boot('workflow');
  try {
    assert.equal($('.launch-card.archive-launch').textContent.includes('Card Archive'), true);
    $('[data-route="archive"].archive-launch').click();
    assert.equal(app.state.route, 'archive');
    assert.equal($('.bottom-nav [data-route="archive"]').getAttribute('aria-current'), 'page');
    const search = $('#card-search'); search.value = 'blue-eyes white'; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(app.state.filtered.length, 1);
    $('.card-inspect').click();
    assert.equal($('#dialog-title').textContent, 'Blue-Eyes White Dragon');
    assert.ok($('.effect-text').textContent.includes('powerful dragon'));
    $('[data-action="add-card"]').click();
    assert.equal(app.state.draft.sections.main[0].quantity, 1);
    $('[data-action="close"]').click();
    $('.bottom-nav [data-route="decks"]').click();
    $('[data-action="deck-options"]').click(); $('[data-action="rename"]').click();
    $('#deck-name').value = 'Pocket Blue-Eyes';
    $('#deck-name-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    $('[data-action="save-deck"]').click();
    assert.equal(app.state.dirty, false);
    assert.equal(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).decks[0].name, 'Pocket Blue-Eyes');
    $('.deck-tray [data-quick-add]').click(); $('.deck-tray [data-quick-remove]').click();
    assert.equal(app.state.draft.sections.main[0].quantity, 1);
    $('[data-action="save-deck"]').click();
    $('[data-action="new-deck"]').click();
    $('#deck-name').value = 'Second strategy';
    $('#deck-name-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(app.state.draft.name, 'Second strategy');
    $('[data-action="deck-options"]').click(); $('[data-action="open-decks"]').click(); $('[data-open-deck]').click();
    assert.equal($('#dialog-title').textContent, 'Keep your changes?');
    $('#discard-draft').click();
    assert.equal(app.state.draft.name, 'Pocket Blue-Eyes');
    $('[data-action="deck-options"]').click(); $('[data-action="rules"]').click(); $('[data-preset="pre"]').click(); $('#apply-rules').click();
    assert.deepEqual(app.state.draft.mechanics, { Fusion: true, Synchro: false, Xyz: false, Pendulum: false, Link: false });
    $('[data-action="deck-options"]').click(); $('[data-action="backups"]').click();
    assert.ok($('[data-action="export-json"]'));
    assert.ok($('[data-action="export-ydk"]'));
    assert.ok($('[data-action="import"]'));
    $('[data-action="close"]').click();
    $('.bottom-nav [data-route="multiplayer"]').click();
    assert.equal(app.state.route, 'multiplayer');
    assert.equal($('.peer-kit').getAttribute('href'),'./Duel-Atlas-LAN.zip');
    assert.match($('.peer-setup').textContent,/Extract All/);
    $('[data-net="mode"]').click();
    assert.equal($('[data-net="host"]').disabled,false);
    $('[data-net="join"]').click();
    assert.equal($('#room-code').disabled,false);
    assert.ok($('#peer-form'));
    $('.bottom-nav [data-route="home"]').click(); $('.launch-card[data-route="solo"]').click();
    assert.equal(app.state.route, 'solo');
    assert.match($('#main').textContent, /[Ss]upported 2010 TCG cards/);
    assert.ok($('[data-duel="start"]'));
    $('#app-menu').click(); assert.ok($('[data-action="install"]')); assert.ok($('[data-action="settings"]'));
    $('[data-action="install"]').click(); assert.match($('#modal').textContent, /Add to Home Screen/);
    $('[data-action="close"]').click();
  } finally { window.close(); }
});
test('saved decks reopen in a new app session', async () => {
  const { window, app } = await boot('reopen', JSON.stringify({ version: 1, decks: [{ id: 'deck-1', name: 'Reopened deck', mechanics: { Fusion: true, Synchro: true, Xyz: true, Pendulum: true, Link: true }, sections: { main: [{ card: cards[0], quantity: 2 }], extra: [], side: [] } }] }));
  try { assert.equal(app.state.draft.name, 'Reopened deck'); assert.equal(app.state.draft.sections.main[0].quantity, 2); } finally { window.close(); }
});
test('persistent deck and archive panes filter and sort without changing saved order or archive search',async()=>{
  let deck=createDeck('Mixed deck','mixed');for(const card of cards)deck=addCard(deck,card);
  const {window,app,$}=await boot('deck-overview',JSON.stringify({version:1,decks:[deck]}));
  try{
    app.navigate('decks');const search=$('#card-search');search.value='Blue-Eyes';search.dispatchEvent(new window.Event('input',{bubbles:true}));
    const before=JSON.stringify(app.state.draft);
    assert.ok($('.builder-deck-panel .deck-tray'));assert.ok($('.builder-archive-panel #archive-panel'));
    assert.deepEqual([...document.querySelectorAll('.tray-card')].map(c=>Number(c.dataset.deckCard)),[89631139,83764718,44095762]);
    $('[data-action="deck-view-filters"]').click();choose($,window,'#deck-category','Trap');$('#deck-category').dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.equal(document.querySelectorAll('.tray-card').length,1);assert.match($('.deck-view-summary').textContent,/1 of 3 cards/);
    $('#deck-query').value='missing';$('#deck-query').dispatchEvent(new window.Event('input',{bubbles:true}));assert.match($('.deck-tray').textContent,/No matching cards/);
    $('#deck-query').value='';$('#deck-query').dispatchEvent(new window.Event('input',{bubbles:true}));
    choose($,window,'#deck-category','All');$('#deck-category').dispatchEvent(new window.Event('change',{bubbles:true}));
    choose($,window,'#deck-sort','atk');$('#deck-sort').dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.equal($('.tray-card').dataset.deckCard,'89631139');assert.equal(JSON.stringify(app.state.draft),before);assert.equal(app.state.dirty,false);
    $('[data-action="close"]').click();const art=$('.tray-card img');$('.tray-card [data-quick-add]').click();assert.equal(totals(app.state.draft).main,4);assert.match($('.deck-view-summary').textContent,/4 of 4 cards/);assert.equal($('.tray-card img'),art,'Quantity edits retain loaded card art');
    assert.equal($('#card-search'),search);assert.equal(search.value,'Blue-Eyes');assert.ok($('.builder-panel-heading #deck-query'));
    for(const section of ['extra','side','main']){$(`[data-section="${section}"]`).click();assert.equal($('.deck-tray').getAttribute('aria-label'),'Scrollable '+section[0].toUpperCase()+section.slice(1)+' Deck · card names, quantities and controls');assert.ok($('#archive-panel'));}
  }finally{window.close();}
});
test('deleting the active saved deck switches drafts and deleting the last deck cannot resurrect it',async()=>{
  const first=addCard(createDeck('First','delete-first'),cards[0]),second=createDeck('Second','delete-second');
  const {window,app,$}=await boot('delete-current',JSON.stringify({version:1,decks:[first,second]}));
  try{
    app.navigate('decks');$('[data-action="deck-options"]').click();$('[data-action="open-decks"]').click();
    $('[data-delete-deck="delete-first"]').click();$('#confirm-delete').click();
    assert.equal(app.state.draft.id,'delete-second');assert.equal(app.state.dirty,false);assert.equal($('#deck-picker option[value="delete-first"]'),null);
    assert.deepEqual(JSON.parse(localStorage.getItem(STORAGE_KEY)).decks.map(d=>d.id),['delete-second']);
    $('[data-delete-deck="delete-second"]').click();$('#confirm-delete').click();
    assert.equal(app.state.decks.length,0);assert.notEqual(app.state.draft.id,'delete-second');assert.equal(app.state.dirty,false);
    $('[data-action="close"]').click();$('[data-action="save-deck"]').click();
    assert.equal(app.state.decks.length,1);assert.ok(app.state.decks.every(d=>!['delete-first','delete-second'].includes(d.id)));
  }finally{window.close();}
});
test('deleting another deck preserves unsaved edits; a failed storage write keeps both deck and draft intact',async()=>{
  const decks=[createDeck('Editing','editing'),createDeck('Remove','remove')];
  const {window,app,$}=await boot('delete-failure',JSON.stringify({version:1,decks}));
  try{
    app.navigate('decks');$('[data-quick-add="89631139"]').click();const draft=JSON.stringify(app.state.draft);
    $('[data-action="deck-options"]').click();$('[data-action="open-decks"]').click();$('[data-delete-deck="remove"]').click();
    const storage=globalThis.localStorage;Object.defineProperty(globalThis,'localStorage',{value:{getItem:storage.getItem.bind(storage),setItem(){throw new Error('Quota');}},configurable:true});
    $('#confirm-delete').click();assert.equal(app.state.decks.length,2);assert.equal(JSON.stringify(app.state.draft),draft);assert.match($('#toast').textContent,/Could not delete/);
    Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});$('#confirm-delete').click();
    assert.equal(app.state.decks.length,1);assert.equal(JSON.stringify(app.state.draft),draft);assert.equal(app.state.dirty,true);
  }finally{window.close();}
});
test('API error has a visible retry action, and corrupt storage stays protected', async () => {
  const { window, app, $ } = await boot('failure', '{broken', true);
  try {
    app.navigate('archive');
    assert.equal(app.state.cardStatus, 'error'); assert.ok($('[data-action="retry"]'));
    app.navigate('decks'); $('[data-action="save-deck"]').click();
    assert.equal(window.localStorage.getItem(STORAGE_KEY), '{broken');
    assert.match($('#toast').textContent, /storage is unavailable/i);
  } finally { window.close(); }
});
test('quick add/remove keeps the search, results, and both scroll positions stable', async () => {
  const { window, app, $ } = await boot('quick-controls');
  try {
    app.navigate('decks');
    const search = $('#card-search');
    search.value = 'blue-eyes'; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    const panel = $('#archive-panel'), tray = $('.deck-tray');
    const add = $('.card-tile [data-quick-add]');
    add.click();
    tray.scrollLeft = 57; panel.scrollTop = 31;
    add.focus(); add.click();
    assert.equal(app.state.draft.sections.main[0].quantity, 2);
    assert.equal($('#card-search'), search);
    assert.equal($('#card-search').value, 'blue-eyes');
    assert.equal($('#archive-panel'), panel);
    assert.equal(panel.scrollTop, 31);
    assert.equal(tray.scrollLeft, 57);
    assert.equal(document.activeElement, add);
    assert.equal($('#modal').open, false);
    $('.card-tile [data-quick-remove]').click();
    assert.equal(app.state.draft.sections.main[0].quantity, 1);
    assert.equal($('.tray-card .copy-count').textContent, '×1');
    $('.card-inspect').click();
    assert.equal($('#modal').open, true);
    assert.equal($('#dialog-title').textContent, cards[0].name);
    assert.equal(app.state.draft.sections.main[0].quantity, 1);
    assert.equal($('.quick-controls button button'), null, 'quick controls are siblings of the inspect button');
  } finally { window.close(); }
});
test('Main, Extra, and Side switch the visible tray and available cards while retaining search', async () => {
  const { window, app, $ } = await boot('section-workspace');
  try {
    app.navigate('decks');
    $('.card-tile [data-quick-add="89631139"]').click();
    assert.equal($('[data-section-count="main"]').textContent, '1/60');
    const search = $('#card-search');
    search.value = 'Blue-Eyes'; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    $('[data-section="extra"]').click();
    assert.equal($('#card-search'), search);
    assert.equal(search.value, 'Blue-Eyes');
    assert.deepEqual(app.state.filtered.map(card => card.id), [23995346]);
    $('.card-tile [data-quick-add]').click();
    assert.equal(app.state.draft.sections.extra[0].quantity, 1);
    assert.equal($('.tray-card [data-card]').dataset.card, '23995346');
    $('[data-section="side"]').click();
    assert.equal(app.state.filtered.length, 2);
    $('.card-tile [data-quick-add="89631139"]').click();
    assert.equal($('.tray-card [data-quick-remove]').dataset.targetSection, 'side');
    assert.deepEqual(totals(app.state.draft), { main: 1, extra: 1, side: 1 });
    $('[data-section="main"]').click();
    assert.equal($('.tray-card [data-card]').dataset.card, '89631139');
    assert.equal($('.tray-card .copy-count').textContent, '×1');
  } finally { window.close(); }
});
test('quick controls enforce copy limits and disable removal at zero', async () => {
  const { window, app, $ } = await boot('quick-limit');
  try {
    app.navigate('archive');
    const add = $('[data-quick-add="89631139"]');
    for (let n = 0; n < 4; n++) add.click();
    assert.equal(app.state.draft.sections.main[0].quantity, 3);
    assert.match($('#toast').textContent, /Copy limit/);
    assert.equal($('#modal').open, false);
    const remove = $('[data-quick-remove="89631139"]');
    for (let n = 0; n < 3; n++) remove.click();
    assert.equal(app.state.draft.sections.main.length, 0);
    assert.equal(remove.disabled, true);
    assert.equal($('.card-tile[data-card-id="89631139"] .copy-count').hidden, true);
  } finally { window.close(); }
});
test('archive toolbar keeps app settings accessible and quantity edits retain search, card art and scroll', async () => {
  const { window, app, $ } = await boot('compact-archive');
  try {
    app.navigate('archive');
    assert.ok($('.archive-toolbar #card-search'));
    assert.equal($('.archive-screen .page-heading'), null);
    $('[data-action="app-info"]').click(); $('[data-action="settings"]').click();
    assert.ok($('[data-action="refresh-settings"]'));
    $('[data-action="close"]').click();
    $('[data-category="Monster"]').click();
    const search = $('#card-search'); search.value = 'Blue-Eyes'; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    const panel = $('#archive-panel'), tile = $('.card-tile[data-card-id="89631139"]'), art = tile.querySelector('img'); panel.scrollTop = 35;
    $('[data-quick-add="89631139"]').click();
    assert.equal(tile.querySelector('.copy-count').textContent, '×1');
    assert.equal($('#card-search'), search); assert.equal(search.value, 'Blue-Eyes');
    assert.equal($('#archive-panel'), panel); assert.equal(panel.scrollTop, 35);
    assert.equal(tile.querySelector('img'), art); assert.equal($('#modal').open, false);
    $('[data-quick-remove="89631139"]').click();
    assert.equal(app.state.draft.sections.main.length, 0);
    tile.querySelector('.card-inspect').click(); assert.match($('.effect-text').textContent, /powerful dragon/);
  } finally { window.close(); }
});
test('top deck switcher opens saved decks directly and protects unsaved changes', async () => {
  let first = addCard(createDeck('First saved', 'first'), cards[0]);
  const second = createDeck('Second saved', 'second');
  const { window, app, $ } = await boot('deck-switcher', JSON.stringify({ version: 1, decks: [first, second] }));
  const choose = id => { $('#deck-picker').value = id; $('#deck-picker').dispatchEvent(new window.Event('change', { bubbles: true })); };
  try {
    app.navigate('decks');
    assert.equal($('#deck-picker').options.length, 2);
    choose('second');
    assert.equal(app.state.draft.id, 'second');
    assert.equal($('#modal').open, false);
    $('[data-quick-add="89631139"]').click();
    choose('first');
    assert.equal(app.state.draft.id, 'second');
    assert.equal($('#deck-picker').value, 'second');
    assert.match($('#dialog-title').textContent, /Keep your changes/);
    $('#save-before-open').click();
    assert.equal(app.state.draft.id, 'first');
    assert.equal(app.state.decks.find(deck => deck.id === 'second').sections.main[0].quantity, 1);
    assert.equal($('.tray-card [data-card]').dataset.card, '89631139');
  } finally { window.close(); }
});
test('filter controls stay inside the deck workspace and saving preserves the result panel', async () => {
  const { window, app, $ } = await boot('builder-filters');
  try {
    app.navigate('decks');
    $('[data-action="filters"]').click();
    choose($,window,'#filters-form input[name="category"]','Spell');
    $('#filters-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(app.state.route, 'decks');
    assert.ok($('#deck-picker'));
    assert.deepEqual(app.state.filtered.map(card => card.id), [83764718]);
    $('[data-quick-add="83764718"]').click();
    const results = $('#archive-panel'); results.scrollTop = 20;
    $('[data-action="save-deck"]').click();
    assert.equal($('#archive-panel'), results);
    assert.equal(results.scrollTop, 20);
    assert.equal(app.state.dirty, false);
  } finally { window.close(); }
});
test('builder, Archive and duel share every taxonomy choice, and independent duel selections persist',async()=>{
  const added=JSON.parse(await readFile(new URL('./era2006-fixtures.json',import.meta.url))).data.filter(c=>['Cyber Dragon','Elemental HERO Flame Wingman'].includes(c.name));
  const catalog=[...cards,...added],{window,app,$}=await boot('shared-taxonomy',null,false,catalog);
  const fields=['race','attribute','subtype','mechanic','spellTrapType'];
  const choices=()=>Object.fromEntries(fields.map(key=>[key,[...document.querySelectorAll(`[name="${key}"]`)].map(o=>({value:o.value,label:o.closest('.radio-card').querySelector('.choice-label').textContent}))]));
  try{
    app.navigate('decks');$('[data-action="filters"]').click();const builder=choices();assert.ok(builder.subtype.some(o=>o.value==='Effect'));assert.ok(builder.attribute.some(o=>o.value==='DIVINE'));
    choose($,window,'[name="subtype"]','Effect');$('#filters-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.deepEqual(app.state.filtered.map(c=>c.name),['Cyber Dragon']);
    app.navigate('archive');assert.deepEqual(app.state.filtered.map(c=>c.name),['Cyber Dragon','Elemental HERO Flame Wingman']);$('[data-action="filters"]').click();assert.deepEqual(choices(),builder);$('[data-action="close"]').click();
    app.navigate('solo');$('[data-duel="filters"]').click();assert.deepEqual(choices(),builder);
    choose($,window,'[name="attribute"]','DIVINE');choose($,window,'[name="subtype"]','Effect');choose($,window,'[name="mechanic"]','Fusion');choose($,window,'[name="spellTrapType"]','Quick-Play');$('#duel-filters').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    const config=JSON.parse(localStorage.getItem('duel-atlas.solo-config.v1'));assert.equal(config.sides[0].attribute,'DIVINE');assert.equal(config.sides[0].subtype,'Effect');assert.equal(config.sides[0].mechanic,'Fusion');assert.equal(config.sides[0].spellTrapType,'Quick-Play');assert.equal(config.sides[1].attribute,'');
    $('[data-duel="filters"]').click();assert.equal($('[name="attribute"]:checked').value,'DIVINE');assert.equal($('[name="spellTrapType"]:checked').value,'Quick-Play');
  }finally{app.navigate('home');window.close();}
});
test('the builder shows loading and updates its card results when an API request completes', async () => {
  const { window, app, $ } = await boot('builder-loading');
  try {
    app.navigate('decks');
    let resolveFetch;
    globalThis.fetch = () => new Promise(resolve => { resolveFetch = resolve; });
    const request = app.requestArchive(true);
    assert.match($('#archive-panel').textContent, /Opening the archive/);
    await new Promise(resolve => setImmediate(resolve));
    resolveFetch({ ok: true, json: async () => ({ data: cards }) });
    await request;
    assert.ok($('.card-tile [data-quick-add]'));
    assert.equal(app.state.cardStatus, 'ready');
    assert.ok($('.deck-tray'));
  } finally { window.close(); }
});
test('Spirit and release-year controls filter results, update year context, and save the year', async () => {
  const spirit = { ...cards[0], id: 16889337, name: 'Aratama', type: 'Spirit Monster', race: 'Fiend', attribute: 'DARK', tcgDate: '2013-11-08' };
  const { window, app, $ } = await boot('spirit-year-filter', null, false, [...cards, spirit]);
  try {
    app.navigate('decks'); $('[data-action="filters"]').click();
    choose($,window,'#filters-form input[name="subtype"]','Spirit');
    $('[data-filter-panel="year"]').click();
    assert.equal($('#year-filter-panel').hidden, false);
    choose($,window,'#release-year','2013'); $('#release-year').dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.match($('#year-context').textContent, /2013/);
    $('#filters-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(app.state.draft.releaseYear, 2013);
    assert.equal(app.state.filters.subtype, 'Spirit');
    assert.deepEqual(app.state.filtered.map(card => card.id), [16889337]);
    assert.match($('#result-meta').textContent, /TCG 2013/);
    $('[data-quick-add="16889337"]').click(); $('[data-action="save-deck"]').click();
    assert.equal(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).decks[0].releaseYear, 2013);
    $('[data-action="filters"]').click();
    assert.equal($('#release-year input:checked').value, '2013');
    $('[data-action="reset-filters"]').click();
    assert.equal(app.state.draft.releaseYear, null);
    assert.equal(app.state.filters.subtype, '');
  } finally { window.close(); }
});
test('card tiles render a third phone column and do not nest compact controls inside inspection', async () => {
  const { window, app, $ } = await boot('three-column-grid');
  try {
    app.navigate('archive');
    const tiles = [...document.querySelectorAll('.card-tile')];
    assert.equal(tiles[0].style.top, tiles[1].style.top);
    assert.equal(tiles[1].style.top, tiles[2].style.top);
    assert.notEqual(tiles[2].style.left, tiles[1].style.left);
    assert.equal($('.card-inspect .quick-controls'), null);
  } finally { window.close(); }
});
const soloCatalog = Array.from({length:24},(_,index)=>({...cards[0],id:500000+index,name:`Classic warrior ${index}`,type:'Normal Monster',race:'Warrior',attribute:'EARTH',level:4,atk:1000+index*40,def:900,desc:'A classic test warrior.',setNames:['Classic test set'],card_images:[]}));
async function waitFor(predicate){const end=Date.now()+12000;while(!predicate()&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,10));assert.ok(predicate(),'UI did not reach its expected ready state');}
test('Solo setup separates AI difficulty from speed and saves independent eligibility, speed, saved decks and builder return', async () => {
  const {window,app,$}=await boot('solo-setup',null,false,soloCatalog);
  const change=(selector,value)=>{const input=$(selector);if(input.type==='radio'){choose($,window,selector,value);return;}input.value=value;input.dispatchEvent(new window.Event('change',{bubbles:true}));};
  try{
    $('.bottom-nav [data-route="solo"]').click();assert.ok($('.solo-setup'));
    $('[data-duel-tab="1"]').click();$('[data-duel="filters"]').click();
    change('#duel-filters [name="race"]','Warrior');change('#duel-filters [name="attribute"]','EARTH');
    choose($,window,'#duel-filters [name="traps"]','block');
    $('#duel-filters').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    let config=JSON.parse(window.localStorage.getItem('duel-atlas.solo-config.v1'));
    assert.equal(config.sides[1].race,'Warrior');assert.equal(config.sides[1].traps,false);assert.equal(config.sides[0].race,'');
    $('[data-duel-tab="2"]').click();assert.equal($('#solo-difficulty').value,'strategic');change('#solo-difficulty','casual');assert.match($('.solo-ai-badge').textContent,/Casual AI/);assert.equal($('.solo-ai-badge').title,'AI learning on this device');change('#solo-ai-speed','relaxed');change('#solo-first','you');
    $('[data-duel-tab="1"]').click();change('#solo-source','saved');$('[data-duel="design"]').click();
    assert.equal(app.state.route,'decks');assert.match($('[data-action="return-solo"]').textContent,/Save & return/);
    assert.equal(app.state.draft.releaseYear,2010);assert.equal(app.state.filtered.length,24);
    $('.card-tile [data-quick-add]').click();$('[data-action="return-solo"]').click();
    assert.equal(app.state.route,'solo');assert.equal($('#solo-source').value,'saved');
    config=JSON.parse(window.localStorage.getItem('duel-atlas.solo-config.v1'));
    assert.equal(config.difficulty,'casual');assert.equal(config.sides[1].deckId,app.state.draft.id);
    assert.equal(config.aiSpeed,'relaxed');
    assert.equal(config.sides[1].size,40);assert.equal(config.sides[1].supplement,true);assert.equal($('#solo-size').options.length,31);
  }finally{app.navigate('home');window.close();}
});
test('a Solo match starts, tracks phases, offers summons, exits cleanly and starts a fresh duel', async () => {
  const {window,app,$}=await boot('solo-play',null,false,soloCatalog);
  try{
    app.navigate('solo');$('[data-duel-tab="2"]').click();
    $('#solo-first').value='you';$('#solo-first').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('#solo-ai-speed').value='fast';$('#solo-ai-speed').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('#solo-animations').checked=false;$('#solo-animations').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('[data-duel="start"]').click();await waitFor(()=>!!$('.duel-arena'));assert.ok($('.duel-arena'));assert.equal(document.querySelectorAll('.duel-board .duel-zone').length,20);
    assert.ok(document.documentElement.classList.contains('duel-playing'));
    assert.equal(document.querySelectorAll('.duel-hand-card').length,5);
    assert.equal($('.duel-phases [aria-current]').textContent,'M1Main 1');
    await waitFor(()=>$('.duel-phases [aria-current]')?.textContent==='M1Main 1'&&Boolean($('[data-duel="next"]')&&!$('[data-duel="next"]').disabled));
    assert.equal($('.duel-phases [aria-current]').textContent,'M1Main 1');
    assert.equal(document.querySelectorAll('.duel-hand-card').length,5,'The first player does not receive an extra automatic draw');
    $('.duel-hand-card').click();assert.match($('.duel-card-actions').textContent,/Normal Summon/);assert.equal($('#modal').open,true);
    [...document.querySelectorAll('[data-duel-group]')].find(b=>b.textContent==='Normal Summon').click();
    assert.equal(document.querySelectorAll('.yours .duel-zone.occupied').length,1);
    $('[data-duel="duel-menu"]').click();$('[data-duel="exit-duel"]').click();assert.equal(app.state.route,'home');assert.equal(document.documentElement.classList.contains('duel-playing'),false);
    app.navigate('archive');assert.equal($('.duel-arena'),null);app.navigate('solo');
    assert.ok($('.solo-setup'));$('[data-duel="start"]').click();await waitFor(()=>$('.duel-arena')?.dataset.moving==='false');assert.equal(document.querySelectorAll('.yours .duel-zone.occupied').length,0);
    $('[data-duel="duel-menu"]').click();$('[data-duel="surrender"]').click();$('[data-duel="confirm-surrender"]').click();
    assert.match($('.duel-prompt').textContent,/Defeat/);assert.ok($('[data-duel="rematch"]'));
    await waitFor(()=>$('.duel-arena').dataset.moving==='false');
    const savedDeckCount=app.state.decks.length;$('[data-duel="duel-menu"]').click();
    assert.equal($('[data-duel-keep]'),null);assert.equal($('[data-duel="save-duel"]'),null);
    assert.equal(document.querySelectorAll('.duel-menu-footer button').length,4);assert.equal(app.state.decks.length,savedDeckCount);
    $('[data-action="close"]').click();$('[data-duel="rematch"]').click();assert.equal($('.solo-setup'),null);await waitFor(()=>!$('.duel-prompt')?.textContent.includes('Defeat')&&$('[data-duel="next"]')&&$('.duel-arena')?.dataset.moving==='false');assert.equal(document.querySelectorAll('.duel-hand-card').length,5);assert.ok($('[data-duel="next"]'));
  }finally{app.navigate('home');window.close();}
});
test('Set monsters use the authentic sideways card back; AI speed and the expanded log work in a match',async()=>{
  const {window,app,$}=await boot('solo-presentation',null,false,soloCatalog);
  const change=(selector,value)=>{const input=$(selector);if(input.type==='radio'){choose($,window,selector,value);return;}input.value=value;input.dispatchEvent(new window.Event('change',{bubbles:true}));};
  try{
    app.navigate('solo');$('[data-duel-tab="2"]').click();change('#solo-first','you');change('#solo-ai-speed','fast');
    $('#solo-animations').checked=false;$('#solo-animations').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('[data-duel="start"]').click();await waitFor(()=>$('.duel-phases [aria-current]')?.textContent==='M1Main 1'&&Boolean($('[data-duel="next"]')&&!$('[data-duel="next"]').disabled));
    $('.duel-hand-card').click();[...document.querySelectorAll('[data-duel-group]')].find(button=>button.textContent==='Set in Defense').click();
    const monster=$('.yours .duel-zone.occupied');assert.ok(monster.classList.contains('defense'));assert.ok(monster.classList.contains('face-down'));
    assert.match($('.yours .duel-zone.occupied .duel-card-visual img').getAttribute('src'),/assets\/card-back.jpg$/);
    assert.match(monster.getAttribute('aria-label'),/Defense Position/);
    $('.duel-log-open').click();assert.ok($('.duel-log-body'));assert.ok($('.duel-log-turn'));
    assert.match($('#duel-log-scroll').textContent,/Turn 1/);assert.match($('#duel-log-scroll').textContent,/Set a monster/);
    assert.ok($('[data-duel="log-latest"]'));$('[data-duel-log-filter="battle"]').click();
    assert.equal($('[data-duel-log-filter="battle"]').getAttribute('aria-pressed'),'true');
    assert.doesNotMatch($('#duel-log-scroll').textContent,/Set a monster/);
    $('[data-action="close"]').click();$('[data-duel="duel-menu"]').click();change('#duel-ai-speed','deliberate');
    assert.equal(JSON.parse(window.localStorage.getItem('duel-atlas.solo-config.v1')).aiSpeed,'deliberate');
  }finally{app.navigate('home');window.close();}
});
test('set generation loads real memberships and preserves a visible retry when dates fail', async()=>{
  const {window,app,$}=await boot('solo-sets',null,false,soloCatalog);
  try{
    app.navigate('solo');globalThis.fetch=async()=>{throw new Error('Offline');};
    $('#solo-source').value='set';$('#solo-source').dispatchEvent(new window.Event('change',{bubbles:true}));
    await new Promise(resolve=>setImmediate(resolve));assert.ok($('[data-duel="sets-retry"]'));
    globalThis.fetch=async url=>String(url).startsWith('file:')?new Response(await readFile(new globalThis.URL(String(url)).pathname)):({ok:true,json:async()=>[{set_name:'Classic test set',tcg_date:'2002-06-26'},{set_name:'Too late',tcg_date:'2007-01-01'}]});
    $('[data-duel="sets-retry"]').click();await new Promise(resolve=>setImmediate(resolve));
    assert.match($('#solo-set').textContent,/Classic test set \(2002\) · 24 cards/);assert.doesNotMatch($('#solo-set').textContent,/Too late/);
    $('#solo-set').value='Classic test set';$('#solo-set').dispatchEvent(new window.Event('change',{bubbles:true}));
    app.navigate('home');app.navigate('solo');assert.equal($('.solo-set-year').textContent,'2002');assert.equal($('#solo-set').value,'Classic test set');
    $('[data-duel="start"]').click();await waitFor(()=>!!$('.duel-arena'));assert.ok($('.duel-arena'));
  }finally{app.navigate('home');window.close();}
});
test('opening phases pause in the expanded log and resume without an extra draw',async()=>{
  const {window,app,$}=await boot('solo-opening-pause',null,false,soloCatalog);
  try{
    app.navigate('solo');$('[data-duel-tab="2"]').click();
    $('#solo-first').value='you';$('#solo-first').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('#solo-animations').checked=false;$('#solo-animations').dispatchEvent(new window.Event('change',{bubbles:true}));
    $('[data-duel="start"]').click();await waitFor(()=>!!$('.duel-log-open'));$('.duel-log-open').click();
    assert.ok($('.duel-log-body'));assert.equal($('#modal').open,true);
    await new Promise(resolve=>setTimeout(resolve,120));
    assert.equal($('.duel-phases').dataset.phase,'main1');assert.equal(document.querySelectorAll('.duel-hand-card').length,5);
    $('[data-action="close"]').click();await waitFor(()=>$('.duel-phases').dataset.phase==='main1'&&Boolean($('[data-duel="next"]')&&!$('[data-duel="next"]').disabled));
    assert.equal(document.querySelectorAll('.duel-hand-card').length,5);
  }finally{app.navigate('home');window.close();}
});
test('archive region cutoffs survive saving, and searching all years retains the name query',async()=>{
  const regional={...cards[0],id:700000,name:'Regional Dragon',misc_info:[{tcg_date:'2005-01-01',ocg_date:'2004-12-31'}],tcgDate:undefined};
  const {window,app,$}=await boot('regional-cutoff',null,false,[regional]);
  try{
    app.navigate('archive');const search=$('#card-search');search.value='Regional Dragon';search.dispatchEvent(new window.Event('input',{bubbles:true}));
    $('[data-action="filters"]').click();$('[data-filter-panel="year"]').click();choose($,window,'#release-year','2004');choose($,window,'[name=releaseBasis]','tcg');$('#filters-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(app.state.filtered.length,0);assert.ok($('[data-action="all-years"]'));$('[data-action="all-years"]').click();assert.equal(app.state.filters.query,'Regional Dragon');assert.equal(app.state.filtered.length,1);
    $('[data-action="filters"]').click();choose($,window,'#release-year','2004');choose($,window,'[name=releaseBasis]','ocg');$('#filters-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(app.state.filtered.length,1);
    $('.card-tile [data-quick-add]').click();app.navigate('decks');$('[data-action="save-deck"]').click();assert.equal(app.state.decks[0].releaseBasis,'ocg');assert.equal(app.state.decks[0].releaseYear,2004);
  }finally{app.navigate('home');window.close();}
});

test('legacy over-limit name variants stay editable and show a copy warning on the compact deck footer',async()=>{
 const catalog=JSON.parse(await readFile(new URL('./deck-alias-fixtures.json',import.meta.url))).data;
 const lady=catalog.find(c=>c.name==='Harpie Lady'),variant=catalog.find(c=>c.name==='Harpie Lady 1');
 const deck=createDeck('Legacy Harpies','legacy-harpies');deck.sections.main=[{card:lady,quantity:3},{card:variant,quantity:1}];
 const {window,app,$}=await boot('legacy-name-limits',JSON.stringify({version:1,decks:[deck]}),false,catalog);
 try{
  app.navigate('decks');assert.match($('.deck-view-summary').textContent,/Copy limit exceeded/);assert.match($('.deck-view-summary').title,/Harpie Lady/);
  $(`.deck-tray [data-quick-remove="${variant.id}"]`).click();assert.doesNotMatch($('.deck-view-summary').textContent,/Copy limit/);
  $('[data-action="save-deck"]').click();assert.equal(app.state.dirty,false);
  assert.equal(app.state.decks[0].sections.main.length,1);
 }finally{window.close();}
});
test('single-year ranges persist and card readers show publication data and ATK/DEF below the art',async()=>{
 const dated=[{...cards[0],id:700001,name:'Early card',tcgDate:'2005-12-31'},{...cards[0],id:700002,name:'Only 2006',tcgDate:'2006-12-31',ocgDate:'2006-01-01',card_sets:[{set_name:'Original set'},{set_name:'Later set'}]},{...cards[0],id:700003,name:'Later card',tcgDate:'2007-01-01'}];
 const {window,app,$}=await boot('year-range-reader',null,false,dated);
 try{
  app.navigate('decks');$('[data-action="filters"]').click();choose($,window,'#release-start-year','2006');choose($,window,'#release-year','2006');$('#filters-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.deepEqual(app.state.filtered.map(c=>c.id),[700002]);assert.match($('#result-meta').textContent,/TCG 2006–2006/);
  $('.card-inspect').click();assert.ok($('.card-art-frame'));assert.ok($('.detail-top .card-battle-stats'));assert.equal($('.detail-meta .card-battle-stats'),null);assert.match($('.card-publication').textContent,/2006-12-31/);assert.match($('.card-publication').textContent,/2006-01-01/);assert.deepEqual([...document.querySelectorAll('.card-set-details li')].map(n=>n.textContent),['Original set','Later set']);
  $('[data-action="add-card"]').click();$('[data-action="close"]').click();$('[data-action="save-deck"]').click();const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)).decks[0];assert.equal(saved.releaseStartYear,2006);assert.equal(saved.releaseYear,2006);
  $('[data-action="filters"]').click();assert.equal($('#release-start-year input:checked').value,'2006');assert.equal($('#release-year input:checked').value,'2006');choose($,window,'#release-start-year','2007');$('#filters-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(app.state.draft.releaseStartYear,2006);assert.ok($('#modal').open);
  $('[data-action="reset-filters"]').click();assert.equal(app.state.draft.releaseStartYear,null);assert.equal(app.state.filtered.length,3);
 }finally{window.close();}
});

test('bulk import preserves a deck saved by another tab after this tab loaded',async()=>{
 const first=createDeck('Original','first'),other=createDeck('Other tab','other'),imported=createDeck('Imported','imported');
 const {window,app,$}=await boot('bulk-import-current-store',JSON.stringify({version:1,decks:[first]}));
 try{
  window.localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,decks:[first,other]}));app.navigate('decks');$('[data-action="deck-options"]').click();$('[data-action="backups"]').click();
  Object.defineProperty($('#import-file'),'files',{value:[new window.File([JSON.stringify({version:1,decks:[imported]})],'backup.json',{type:'application/json'})],configurable:true});$('#import-file').dispatchEvent(new window.Event('change',{bubbles:true}));
  for(let n=0;n<200&&!app.state.decks.some(d=>d.name==='Imported');n++)await new Promise(resolve=>setTimeout(resolve,5));
  const stored=JSON.parse(window.localStorage.getItem(STORAGE_KEY)).decks;assert.equal(stored.length,3);assert.ok(stored.some(d=>d.id==='other'));assert.ok(stored.some(d=>d.name==='Imported'));
 }finally{window.close();}
});
test('resetting only the release region marks the deck dirty',async()=>{
 const deck=createDeck('OCG','region');deck.releaseBasis='ocg';const {window,app,$}=await boot('reset-region-dirty',JSON.stringify({version:1,decks:[deck]}));
 try{app.navigate('archive');assert.equal(app.state.dirty,false);$('[data-action="filters"]').click();$('[data-action="reset-filters"]').click();assert.equal(app.state.draft.releaseBasis,'tcg');assert.equal(app.state.dirty,true);}finally{window.close();}
});

test('direct reply shows waiting, times out, and returns to the Wi-Fi setup without a stale connection',async t=>{
  const {window,app,$}=await boot('reply-timeout');
  const {signalText}=await import('../src/peer-link.js');
  const prior=globalThis.RTCPeerConnection;
  const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1\r\n';
  let closed=false;
  globalThis.RTCPeerConnection=class{
    iceGatheringState='complete';
    async setRemoteDescription(){}
    async createAnswer(){return {type:'answer',sdp};}
    async setLocalDescription(value){this.localDescription=value;}
    close(){closed=true;}
  };
  try{
    t.mock.timers.enable({apis:['Date','setInterval']});
    app.navigate('multiplayer/'+signalText({type:'offer',sdp}));
    $('#peer-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await new Promise(resolve=>setImmediate(resolve));
    assert.match($('#pair-text').textContent,/Waiting for the host/);
    assert.equal($('#pair-seconds').textContent,'120s');
    t.mock.timers.tick(5000);
    assert.equal($('#pair-seconds').textContent,'115s');
    t.mock.timers.tick(115000);
    assert.ok(closed);
    assert.match($('#peer-notice').textContent,/No confirmation/);
    assert.ok($('.peer-setup .peer-kit'));
    assert.equal($('#peer-output'),null);
  }finally{
    t.mock.timers.reset();
    globalThis.RTCPeerConnection=prior;window.close();
  }
});
