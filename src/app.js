import {EDISON, FORMAT_KEY, edisonCatalog, edisonLimit, edisonStatus, restriction, edisonWarnings} from './duel/edison.js';
import {installDisplay} from './display.js';
import {compass} from './duel/arena-art.js';
import {loadSoloCatalog,reconcilePool} from './duel/solo-catalog.js';
import {radioGroup,permissionGroup,choicePanels,choices,mountChoices,radioValue,paintChoices} from './menu-controls.js';
import {createShowcase} from './home-showcase.js';
import {publicationHTML,cardFactsHTML,battleStatsHTML} from './card-details.js';
import { VERSION, MECHANICS, SECTIONS, LIMITS, createDeck, validName, totals, addCard, removeCard, deckWarnings, readDecks, readDeckStore, mergeSavedDecks, saveDeck, deleteSavedDeck, exportJSON, importJSON, exportYDK, importYDK, isExtra, validateDeck, STORAGE_KEY, filterCards } from './core.js';
import { loadCards, browserCardCache } from './cards.js';
import { icon } from './icons.js';
import { MIN_RELEASE_YEAR, currentYear, normalizeReleaseYear, hydrateDeckDates, buildYearHighlights } from './era.js';
import { cardGridLayout } from './layout.js';
import { visibleDeckEntries } from './deck-view.js';
import { patchArena as patchContent } from './duel/dom.js';
import { createSoloController } from './duel/ui.js';
import { support, ERA_YEAR } from './duel/catalog.js';
import {ATTRIBUTES,MONSTER_TYPES,SUBTYPES,SPELL_TRAP_TYPES} from './card-filters.js';

const $ = (selector, root = document) => root.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const main = $('#main'), modal = $('#modal');
const display=installDisplay(window,document,toast);
const state = { route: 'home', cards: [], cardIndex: new Map(), cardStatus: 'loading', source: '', cardError: '', cacheWarning: false, filters: { query: '', category: 'All', attribute: '', race: '', subtype: '', mechanic: '', spellTrapType: '', sort: 'az' }, filtered: [], yearHighlights: new Map(), decks: [], draft: createDeck(), section: 'main', dirty: false, storageError: '', storageWarning:'' };
let cache;
try {
  state.decks = readDecks(localStorage,{onRejected:rows=>state.storageWarning=`${rows.length} damaged deck entries were preserved for recovery. Back up all decks before clearing storage.`});
  if (state.decks.length) state.draft = structuredClone(state.decks[0]);
} catch (error) { state.storageError = error.message; }
try { cache = browserCardCache(); } catch { /* API browsing can work without IndexedDB. */ }
let toastTimer, gridObserver, gridFrame, previousFocus, detailCard, cardRequest;
let duelDesign = null, homeShowcase;
const deckView = {query:'',category:'All',sort:'type'};
let snapshot,soloCards,soloRequest,edisonCards,recoveryCards;
let format=EDISON;
try{if(localStorage.getItem(FORMAT_KEY)==='lab')format='lab';}catch{/* use the offline default */}
const formatLabel=()=>format===EDISON?'Edison':'Lab';
const blocked=card=>format===EDISON?restriction(state.draft,card):'';
function showFormat(){
  showDialog(`${dialogHeader('Play format')}
    <button class="menu-item" data-action="use-edison" aria-pressed="${format===EDISON}">${icon('solo')}<span>Edison · April 2010<small>March limits, opening draw, ignition priority and one active Field Spell. 8,000 LP.</small></span></button>
    <button class="menu-item" data-action="use-lab" aria-pressed="${format==='lab'}">${icon('archive')}<span>Lab · Free build<small>Full online archive. Solo uses the broader 2010 pool with modern rules and no banlist.</small></span></button>
    <p>Applies to the archive, deck builder and new duels. Saved decks stay intact. Saved duels keep their rules.</p>`,'format-body');
}
function setFormat(next){
  closeDialog();
  if(format===next)return;
  if(solo.hasLiveMatch()){toast('Save and exit the current duel to change formats.');return;}
  format=next;
  try{localStorage.setItem(FORMAT_KEY,format);}catch{toast('Format changed for this session only.');}
  Object.assign(state,{cards:[],cardIndex:new Map(),cardStatus:'loading',cardError:'',source:'',yearHighlights:new Map()});
  if(format===EDISON&&edisonCards)installEdison();
  navigate(state.route);
}
function installEdison(){
  state.cards=edisonCards;
  state.cardIndex=new Map(state.cards.map(c=>[c.id,c]));
  state.yearHighlights=buildYearHighlights(state.cards);
  state.source=EDISON;
  state.cardStatus='ready';
  if(state.route==='decks')refreshDeckWorkspace();
  if(['archive','decks'].includes(state.route))updateArchive();
}
function checkAddition(card){
  const reason=blocked(card);
  if(reason)throw Error(reason);
}

function prepareSolo(){
  if(soloRequest)return soloRequest;
  soloRequest=loadSoloCatalog().then(result=>{
    snapshot=result;
    soloCards=format!==EDISON&&state.cards.length?reconcilePool(result.cards,state.cards):result.cards;
    edisonCards=edisonCatalog(result.cards);
    const baseIds=new Set(result.cards.map(c=>c.id));
    recoveryCards=[...result.cards,...edisonCards.filter(c=>!baseIds.has(c.id))];
    if(format===EDISON)installEdison();
    if(state.route==='solo'&&!solo.hasLiveMatch())solo.refresh();
  }).catch(error=>{
    soloRequest=null;
    if(format===EDISON){
      state.cardStatus='error';
      state.cardError=error.message;
      if(state.route==='solo'&&!solo.hasLiveMatch())solo.refresh();
      else updateArchive();
    }else if(!state.cards.length)requestArchive();
  });
  return soloRequest;
}
const solo = createSoloController({ main, modal, getSnapshot:()=>snapshot,getFormat:()=>format,defaultResponse:'auto',
  getCards: () => format===EDISON?edisonCards||[]:soloCards||state.cards,
  getRecoveryCards:()=>recoveryCards||state.cards, getDecks: () => state.decks, getStatus: () => format!==EDISON&&soloCards?'ready':state.cardStatus, showDialog, dialogHeader, closeDialog, toast,
  onExit: () => navigate('home'),
  onDesign: (side, deck, eligibility) => confirmReplace(() => {
    duelDesign = side;
    state.draft = deck ? structuredClone(deck) : createDeck(side === 0 ? 'My classic deck' : 'AI classic deck');
    state.draft.releaseYear = Number(eligibility.cutoff.slice(0,4)); state.dirty = !deck; state.section = 'main';
    state.filters = { query: '', category: 'All', attribute: '', race: '', subtype: '', mechanic: '', spellTrapType: '', sort: 'az' };
    navigate('decks');
  })
});
const sectionName = section => ({ main: 'Main', extra: 'Extra', side: 'Side' })[section];
const imageURL = (card, small = false) => {
  const value = card.card_images?.[0]?.[small ? 'image_url_small' : 'image_url'];
  return /^https:\/\/images\.ygoprodeck\.com\/images\/cards(?:_small)?\/\d+\.jpg$/.test(value || '') ? value : '';
};
const imageTag = (card, small = false, className = '') => {
  const url = imageURL(card, small);
  return url ? `<img class="${className}" src="${escape(url)}" alt="${escape(card.name)} card" data-fallback-name="${escape(card.name)}" data-kind="${cardAccent(card)}" loading="lazy" decoding="async">` : `<span class="image-fallback atlas-card-fallback ${className}" data-kind="${cardAccent(card)}" aria-label="Card image unavailable">${escape(card.name)}</span>`;
};
function toast(message, error = false) {
  const element = $('#toast');
  clearTimeout(toastTimer);
  delete element.dataset.pack;
  element.textContent = message;
  element.classList.toggle('error', error);
  element.hidden = false;
  toastTimer = setTimeout(() => element.hidden = true, error ? 6500 : 3500);
}
function showDialog(content, className = '') {
  const reader=className==='duel-card-viewer'&&typeof modal.show==='function';
  if (!modal.open) previousFocus = document.activeElement;
  if(modal.open&&reader!==(modal.dataset.reader==='true'))modal.close();
  modal.dataset.reader=String(reader);
  modal.innerHTML = `<div class="dialog-body ${className}">${content}</div>`;
  if (!modal.open){
    if(reader)modal.show();else modal.showModal();
  }
  if(reader)modal.querySelector('.reader-scroll')?.focus({preventScroll:true});
}
function dialogHeader(title) { return `<div class="dialog-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button></div>`; }
function closeDialog() { modal.close(); detailCard = null; previousFocus?.isConnected && previousFocus.focus({ preventScroll: true }); }
modal.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
modal.addEventListener('click', event => { if (event.target === modal) { const r = modal.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog(); } });
document.addEventListener('error', event => {
  if (event.target.tagName === 'IMG' && event.target.src.includes('images.ygoprodeck.com')) {
    if (event.target.dataset.imageFallback) {
      const fallback = event.target.dataset.imageFallback;
      delete event.target.dataset.imageFallback;
      event.target.src = fallback;
      return;
    }
    const placeholder = document.createElement('span');
    placeholder.className = 'image-fallback ' + event.target.className;
    placeholder.dataset.failedImage = event.target.getAttribute('src');
    placeholder.setAttribute('aria-label', 'Card image unavailable');
    if(event.target.dataset.fallbackName){
      placeholder.dataset.kind=event.target.dataset.kind;
      placeholder.classList.add('atlas-card-fallback');
      placeholder.textContent=event.target.dataset.fallbackName;
    }else placeholder.innerHTML = icon('deck');
    event.target.replaceWith(placeholder);
  }
}, true);
function navigate(route, focus = true) {
  homeShowcase?.destroy();
  solo.leave();
  $('#format-switch').textContent=formatLabel()+' ▾';
  const routes = ['home', 'archive', 'decks', 'multiplayer', 'solo'];
  state.route = routes.includes(route) ? route : 'home';
  if (location.hash !== '#' + state.route) history.replaceState(null, '', '#' + state.route);
  if (modal.open) closeDialog();
  gridObserver?.disconnect();
  document.querySelectorAll('.bottom-nav button').forEach(button => {
    if (button.dataset.route === state.route) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  if (state.route === 'home') renderHome();
  if (state.route === 'archive') renderArchive();
  if (state.route === 'decks') renderDeck();
  if (state.route === 'multiplayer') renderMultiplayer();
  if (state.route === 'solo') {solo.enter();prepareSolo();}
  if (['decks','archive'].includes(state.route)&&state.cardStatus==='loading')requestArchive();
  if (focus) main.focus({ preventScroll: true });
}
function renderHome() {
  homeShowcase?.destroy();
  const archiveStatus = format===EDISON?'Edison · April 2010':state.cardStatus === 'ready' ? `${state.cards.length.toLocaleString()} cards ${state.source === 'api' ? 'in your archive' : 'available from cache'}` : state.cardStatus === 'loading' ? 'Classic cards ready for Solo' : 'Archive unavailable · open to retry';
  main.innerHTML = `<section class="screen home" aria-label="Home">
    <div class="home-hero card-showcase" aria-label="Classic card artwork"><h1 class="sr-only">Duel Atlas</h1><div class="showcase-fallback" aria-hidden="true"><img src="./assets/emblem.svg" alt=""></div><img class="showcase-image" alt=""><img class="showcase-image" alt=""><div class="showcase-shade"></div><div class="showcase-top"><span class="eyebrow">THE DUELIST’S GALLERY</span><span class="showcase-edition">1996 — ${ERA_YEAR}</span></div><div class="showcase-bottom"><div><span class="showcase-type">A WORLD OF DUELS</span><strong class="showcase-name">Duel Atlas</strong></div><div class="showcase-controls"><button type="button" data-showcase-pause aria-label="Pause artwork slideshow">${icon('pause')}</button><button type="button" data-showcase-next aria-label="Next card artwork">→</button></div></div></div>
    <div class="home-paths"><div class="home-status"><span class="status-dot"></span><span>${escape(archiveStatus)}<small>${state.decks.length} saved deck${state.decks.length === 1 ? '' : 's'}</small></span></div><div class="section-label"><span>CHOOSE YOUR PATH</span><span>THROUGH ${ERA_YEAR}</span></div><div class="home-grid">
      <button class="launch-card solo-launch-card" data-route="solo">${icon('solo')}<span class="arrow" aria-hidden="true">${icon('open')}</span><span class="soon-label">PLAY SOLO</span><strong>Enter the arena</strong><small>${format===EDISON?'Edison · March limits':'2010 card pool · Modern rules'}</small><span class="arena-preview" aria-hidden="true">${compass}</span></button>
      <button class="launch-card archive-launch" data-route="archive">${icon('archive')}<span class="arrow" aria-hidden="true">${icon('open')}</span><strong>Card Archive</strong><small>Search cards and effects</small></button>
      <button class="launch-card" data-route="decks">${icon('deck')}<span class="arrow" aria-hidden="true">${icon('open')}</span><strong>Deck Builder</strong><small>Create and edit decks</small><span class="home-deck-fan" aria-hidden="true"><i></i><i></i><i></i></span></button>
      <button class="launch-card coming" data-route="multiplayer">${icon('people')}<strong>Multiplayer</strong><span class="soon-label">COMING SOON</span></button>
    </div></div>
  </section>`;
  homeShowcase=createShowcase(main.querySelector('.card-showcase'));
}
function renderArchive() {
  main.innerHTML = `<section class="screen card-workspace archive-screen" aria-label="Card Archive"><h1 class="sr-only">Card Archive</h1>
    <div class="archive-toolbar">${searchControls()}
      <div class="category-tabs" aria-label="Card category">${[['All', 'All'], ['Monster', 'Monster'], ['Spell', 'Spell'], ['Trap', 'Trap'], ['Extra', 'Extra Deck']].map(([key, label]) => `<button data-category="${key}" aria-pressed="${state.filters.category === key}">${label}</button>`).join('')}</div>
      <button class="icon-button archive-menu" data-action="app-info" aria-label="App menu" aria-haspopup="dialog">⋯</button>
    </div>
    <div class="archive-panel" id="archive-panel" aria-label="Scrollable card results" tabindex="0"></div>
    <div class="result-meta" id="result-meta" role="status"></div>
  </section>`;
  $('#card-search').addEventListener('input', event => { state.filters.query = event.target.value; updateArchive(); });
  updateArchive();
}
function searchControls() {
  const filtered = Boolean(state.filters.attribute || state.filters.race || state.filters.subtype || state.filters.mechanic || state.filters.spellTrapType || (state.draft.releaseYear !== null || state.draft.releaseStartYear!=null) || state.filters.sort !== 'az' || state.filters.category !== 'All');
  return `<div class="search-row"><div class="search-wrap">${icon('search')}<label class="sr-only" for="card-search">Search card name, archetype, or effect text</label><input id="card-search" type="search" placeholder="Search archive…" value="${escape(state.filters.query)}" autocomplete="off"><button class="search-clear" data-action="clear-search" aria-label="Clear search">×</button></div><button class="filter-toggle" data-action="filters" data-active="${filtered}" aria-haspopup="dialog" aria-label="Filter and sort cards">${icon('filter')}</button></div>`;
}
function defaultCardSection(card) {
  return state.route === 'decks' && state.section === 'side' ? 'side' : isExtra(card) ? 'extra' : 'main';
}
function sectionCopies(card, section) {
  return state.draft.sections[section].find(entry => entry.card.id === card.id)?.quantity || 0;
}
function cardAccent(card) {
  return isExtra(card) ? 'extra' : card.type === 'Spell Card' ? 'spell' : card.type === 'Trap Card' ? 'trap' : 'monster';
}
function quickControls(card, section, tray = false) {
  const quantity = sectionCopies(card, section);
  const supported = !/Token|Skill Card/.test(card.type)&&!blocked(card);
  const cap=edisonLimit(card);
  const badge=format===EDISON&&cap<3?`<span class="format-limit" data-limit="${cap}" title="${edisonStatus(card)}" aria-label="${edisonStatus(card)}">${cap||'×'}</span>`:'';
  return `${badge}<span class="copy-count" ${quantity ? '' : 'hidden'} aria-label="${quantity} copies in ${sectionName(section)} Deck">×${quantity}</span><div class="quick-controls" aria-label="Change ${escape(card.name)} quantity in ${sectionName(section)} Deck"><button class="quick-remove" data-quick-remove="${card.id}" data-target-section="${section}" ${tray ? 'data-in-tray="true"' : ''} aria-label="Remove one ${escape(card.name)} from ${sectionName(section)} Deck" ${quantity ? '' : 'disabled'}>−</button><button class="quick-add" data-quick-add="${card.id}" data-target-section="${section}" ${tray ? 'data-in-tray="true"' : ''} aria-label="Add one ${escape(card.name)} to ${sectionName(section)} Deck" ${supported ? '' : 'disabled'}>+</button></div>`;
}
function syncQuickControls(tile, card, section) {
  const quantity = sectionCopies(card, section), badge = $('.copy-count', tile);
  badge.textContent = '×' + quantity; badge.hidden = !quantity;
  badge.setAttribute('aria-label', `${quantity} copies in ${sectionName(section)} Deck`);
  $('.quick-remove', tile).disabled = !quantity;
  if(format===EDISON)$('.quick-add',tile).disabled=!!blocked(card);
}
function updateArchive() {
  const panel = $('#archive-panel');
  if (!panel) return;
  gridObserver?.disconnect();
  if (state.cardStatus !== 'ready') {
    $('#result-meta').innerHTML = state.cardStatus === 'loading' ? 'Loading the complete archive · one request' : 'Connection needed for your first download';
    panel.innerHTML = state.cardStatus === 'loading' ? `<div class="empty-state"><div class="loading-mark">${icon('deck')}</div><h3>Opening the archive</h3><p>Fetching the full card database. Search and filters will work on your device.</p></div>` : `<div class="empty-state">${icon('wifi')}<h3>Let’s reconnect</h3><p>${escape(state.cardError)}</p><button class="primary" data-action="retry">Retry card archive</button></div>`;
    return;
  }
  state.filtered = filterCardsForUI();
  const activeFilters = [state.filters.attribute, state.filters.race, state.filters.subtype, state.filters.mechanic, state.filters.spellTrapType].filter(Boolean).join(' · ');
  const source = state.source === 'offline' ? 'Offline cache' : state.source === 'cache' ? 'Saved archive' : 'Live archive';
  $('#result-meta').innerHTML = `<span><strong>${state.filtered.length.toLocaleString()}</strong> cards · ${escape((state.draft.releaseBasis||'tcg').toUpperCase())} ${state.draft.releaseStartYear?state.draft.releaseStartYear+'–':''}${state.draft.releaseYear ?? (format===EDISON?ERA_YEAR:currentYear())}${activeFilters ? ` · ${escape(activeFilters)}` : ''}</span><button data-action="format" aria-haspopup="dialog">${formatLabel()} ▾</button>${format===EDISON?'':`<button data-action="retry" aria-label="Refresh archive from the card API">${source} ↻</button>`}`;
  if (!state.filtered.length) { panel.innerHTML = `<div class="empty-state">${icon('search')}<h3>No cards found</h3><p>Try another name or clear your filters. Historical years use the first playable edition in your selected region. ${/slifer|obelisk|winged dragon of ra|god card/i.test(state.filters.query)?'The God Cards’ playable TCG editions arrived after 2002.':''}</p><button data-action="all-years">Search all years</button><button data-action="reset-filters">Clear search & filters</button></div>`; return; }
  panel.scrollTop = 0;
  panel.innerHTML = '<div class="virtual-grid" id="virtual-grid"></div>';
  panel.onscroll = () => { cancelAnimationFrame(gridFrame); gridFrame = requestAnimationFrame(renderGrid); };
  if (typeof ResizeObserver !== 'undefined') { gridObserver = new ResizeObserver(renderGrid); gridObserver.observe(panel); }
  renderGrid();
}
// All results remain in one continuous scroll range; no next-page controls.
function filterCardsForUI() {
  const filtered = filterCards(state.cards, { ...state.filters, year: state.draft.releaseYear, startYear:state.draft.releaseStartYear, releaseBasis:state.draft.releaseBasis });
  if (state.route !== 'decks') return filtered;
  return filtered.filter(card => (format!==EDISON||edisonLimit(card)>0) && (!Number.isInteger(duelDesign) || support(card).ok) && !/Token|Skill Card/.test(card.type) && (state.section === 'side' || isExtra(card) === (state.section === 'extra')));
}
function renderGrid() {
  const panel = $('#archive-panel'), grid = $('#virtual-grid');
  if (!panel || !grid) return;
  const width = grid.clientWidth || panel.clientWidth || 350;
  const { columns, gap, tileWidth, tileHeight, stride } = cardGridLayout(width,panel.clientHeight);
  const startRow = Math.max(0, Math.floor(panel.scrollTop / stride) - 1);
  const endRow = Math.min(Math.ceil(state.filtered.length / columns), Math.ceil((panel.scrollTop + (panel.clientHeight || 500)) / stride) + 1);
  grid.style.height = `${Math.ceil(state.filtered.length / columns) * stride - gap}px`;
  const existing = new Map([...grid.children].map(element => [element.dataset.cardId, element]));
  const needed = new Set();
  state.filtered.slice(startRow * columns, endRow * columns).forEach((card, offset) => {
    const index = startRow * columns + offset;
    const key = String(card.id); needed.add(key);
    let tile = existing.get(key);
    if (!tile) {
      const template = document.createElement('template');
      template.innerHTML = `<article class="card-tile" data-card-id="${card.id}" data-kind="${cardAccent(card)}"><button class="card-inspect" data-card="${card.id}" aria-label="Inspect ${escape(card.name)}">${imageTag(card, true, 'card-image')}<strong>${escape(card.name)}</strong></button>${quickControls(card, defaultCardSection(card))}</article>`;
      tile = template.content.firstElementChild;
      grid.append(tile);
    }
    tile.style.cssText = `width:${tileWidth}px;height:${tileHeight}px;left:${(index % columns) * (tileWidth + gap)}px;top:${Math.floor(index / columns) * stride}px`;
    syncQuickControls(tile, card, defaultCardSection(card));
  });
  for (const [key, tile] of existing) if (!needed.has(key) && !tile.contains(document.activeElement)) tile.remove();
}
async function requestArchive(force = false) {
  if(format===EDISON){
    state.cardStatus='loading';
    if(edisonCards)return installEdison();
    return prepareSolo();
  }
  if (cardRequest) return cardRequest;
  state.cardStatus = 'loading';
  if (state.route === 'archive' || state.route === 'decks') updateArchive();
  if (state.route === 'home') renderHome();
  cardRequest = (async () => {
    try {
      const result = await loadCards({ cache, force, onStale:cached=>{
        if(format===EDISON)return;
        state.cards=cached.cards;state.cardIndex=new Map(state.cards.map(c=>[c.id,c]));
        state.cardStatus='ready';state.source='cache';
        if(['archive','decks'].includes(state.route))updateArchive();
      } });
      if(format===EDISON)return;
      if(snapshot)soloCards=reconcilePool(snapshot.cards,result.cards);
      state.cards = result.cards; state.cardIndex = new Map(result.cards.map(c => [c.id, c]));
      state.decks = state.decks.map(deck => hydrateDeckDates(deck, state.cardIndex));
      state.draft = hydrateDeckDates(state.draft, state.cardIndex);
      state.yearHighlights = buildYearHighlights(state.cards);
      if (state.route === 'decks') refreshDeckWorkspace();
      state.source = result.source; state.cacheWarning = result.cacheWarning; state.cardStatus = 'ready';
      if (result.source === 'offline') toast('Using your saved archive. The API is unavailable.');
      if (result.cacheWarning) toast('Cards loaded. This browser could not save the archive for offline use.', true);
    } catch (error) { if(format===EDISON)return;state.cardStatus = 'error'; state.cardError = error.message; }
    finally {
      cardRequest = null;
      if (state.route === 'archive' || state.route === 'decks') updateArchive();
      if (state.route === 'home') renderHome();
      if (state.route === 'solo'&&!solo.hasLiveMatch()) solo.refresh();
    }
  })();
  return cardRequest;
}
function yearContextHTML(value,basis=state.draft.releaseBasis||'tcg') {
  const region=basis==='earliest'?'earliest TCG / OCG':basis.toUpperCase();
  const year = normalizeReleaseYear(value) ?? (format===EDISON?ERA_YEAR:currentYear());
  const context = (basis==='tcg'?state.yearHighlights:buildYearHighlights(state.cards,basis)).get(year);
  if(!context&&format===EDISON&&year>ERA_YEAR)return `<strong>${year} · ${region}</strong><p>The Edison pool ends in April 2010. Choose Lab to browse later releases.</p>`;
  if (!context) return `<strong>${year} · ${region} context</strong><p>Load the archive to see this year’s additions.</p>`;
  const lines = [];
  if (context.introduced.length) lines.push(`New types / mechanics: ${context.introduced.join(', ')}.`);
  if (context.archetypes.length) lines.push(`New archetypes: ${context.archetypes.join(', ')}.`);
  if (!lines.length) lines.push(`${context.newCards.toLocaleString()} new cards with recorded ${region} dates. No new type or mechanic is recorded for this year.`);
  return `<strong>New in ${year} · from ${region} release data</strong><ul>${lines.map(line => `<li>${escape(line)}</li>`).join('')}</ul>`;
}
function showFilters() {
  const through=format===EDISON?ERA_YEAR:currentYear();
  const years=Array.from({length:through-MIN_RELEASE_YEAR+1},(_,i)=>String(through-i));
  const selectedYear=state.draft.releaseYear,selectedStart=state.draft.releaseStartYear??null;
  // Allow a Lab deck to keep its saved date range while editing other filters.
  const keptYears=[selectedYear,selectedStart].filter(y=>y&&y>through);
  for(const year of new Set(keptYears))years.push(String(year));
  const groups=[
    {name:'category',title:'Category',values:[['All','All cards'],['Monster','Monster'],['Spell','Spell'],['Trap','Trap'],['Extra','Extra Deck']]},
    {name:'attribute',title:'Monster attribute',values:choices(ATTRIBUTES)},
    {name:'race',title:'Monster type',values:choices(MONSTER_TYPES)},
    {name:'subtype',title:'Monster subtype',values:choices(SUBTYPES)},
    {name:'mechanic',title:'Mechanic',values:choices(MECHANICS)},
    {name:'spellTrapType',title:'Spell / Trap type',values:choices(SPELL_TRAP_TYPES)},
    {name:'sort',title:'Sort order',mode:'choice',values:[['az','Name A–Z'],['za','Name Z–A'],['atk','Highest ATK'],['level','Highest level / rank / Link']]}
  ].map(group=>({...group,value:state.filters[group.name]}));
  const dates=[
    {name:'startYear',id:'release-start-year',title:'Beginning year',mode:'minimum',value:selectedStart??'',values:[['','Any year'],...years.map(y=>[y,y])]},
    {name:'year',id:'release-year',title:'End year',mode:'maximum',value:selectedYear??'current',values:[['current',format===EDISON?'Edison (April 2010)':`Today (${currentYear()})`],...years.slice(1).map(y=>[y,y])]},
    {name:'releaseBasis',title:'Release region',mode:'choice',value:state.draft.releaseBasis||'tcg',values:[['tcg','TCG · international'],['ocg','OCG · Japan / Asia'],['earliest','Earliest TCG or OCG']]}
  ];
  showDialog(`${dialogHeader('Card filters')}<form id="filters-form">
    <div class="filter-tabs" role="tablist" aria-label="Filter panels"><button type="button" id="card-filter-tab" role="tab" aria-selected="true" aria-controls="card-filter-panel" data-filter-panel="cards">Card filters</button><button type="button" id="year-filter-tab" role="tab" aria-selected="false" aria-controls="year-filter-panel" data-filter-panel="year">Release dates · ${selectedStart?selectedStart+'–':''}${selectedYear??currentYear()}</button></div>
    <div id="card-filter-panel" class="filter-panel" role="tabpanel" aria-labelledby="card-filter-tab"><p class="choice-help">Choose one per group. <span class="allowed-key">✓ Allowed</span><span class="blocked-key">× Excluded</span> · All allows the entire group.</p>${choicePanels(groups,'archive-choice')}</div>
    <div id="year-filter-panel" class="filter-panel" role="tabpanel" aria-labelledby="year-filter-tab" hidden>${choicePanels(dates,'date-choice')}<div id="year-context" class="year-context" role="status" aria-live="polite">${yearContextHTML(selectedYear)}</div><p class="year-help">Choose the same year twice for one year only. Uses the first release in your selected region. Undated cards appear only with Any year → Today.</p></div>
    <div class="dialog-actions"><button type="button" data-action="reset-filters">Reset filters</button><button class="primary" type="submit">Show cards</button></div>
  </form>`, 'filter-body');
  mountChoices(modal);
  const activatePanel = panel => {
    const year = panel === 'year';
    $('#card-filter-panel').hidden = year; $('#year-filter-panel').hidden = !year;
    $('#card-filter-tab').setAttribute('aria-selected', String(!year)); $('#year-filter-tab').setAttribute('aria-selected', String(year));
  };
  modal.querySelectorAll('[data-filter-panel]').forEach(button => {
    button.onclick = () => activatePanel(button.dataset.filterPanel);
    button.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const panel = event.key === 'Home' ? 'cards' : event.key === 'End' ? 'year' : button.dataset.filterPanel === 'cards' ? 'year' : 'cards';
      activatePanel(panel); $(`[data-filter-panel="${panel}"]`).focus({ preventScroll: true });
    };
  });
  $('#filters-form').addEventListener('change',()=>{
    $('#year-context').innerHTML=yearContextHTML(radioValue(modal,'year'),radioValue(modal,'releaseBasis'));
  });
  $('#filters-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target)), year = normalizeReleaseYear(data.year), startYear=normalizeReleaseYear(data.startYear);
    if(startYear!==null&&startYear>(year??through)){toast('Beginning year cannot be after the end year.',true);return;}
    if(state.draft.releaseStartYear!==startYear){state.draft.releaseStartYear=startYear;state.dirty=true;}
    delete data.startYear;
    const releaseBasis=data.releaseBasis; delete data.releaseBasis;
    delete data.year; Object.assign(state.filters, data);
    if(state.draft.releaseBasis!==releaseBasis){state.draft.releaseBasis=releaseBasis;state.dirty=true;}
    if (state.draft.releaseYear !== year) { state.draft = { ...state.draft, releaseYear: year }; state.dirty = true; }
    closeDialog(); if (state.route === 'decks') renderDeck(); else renderArchive();
  });
}
function inspectCard(card) {
  detailCard = card;
  const defaultSection = defaultCardSection(card);
  const supported = !/Token|Skill Card/.test(card.type)&&!blocked(card);
  showDialog(`${dialogHeader(escape(card.name))}<div class="detail-top card-reader-visual"><div class="card-art-frame">${imageTag(card)}</div>${battleStatsHTML(card)}</div><section class="detail-right"><div class="detail-meta">${cardFactsHTML(card)}${format===EDISON?`<span class="pill gold">Edison · ${edisonStatus(card)}</span>`:''}${publicationHTML(card)}</div><div class="effect-text" tabindex="0" aria-label="Scrollable card effect text">${escape(card.desc || 'No effect text available.')}</div>
    <p id="detail-error" class="inline-error" role="alert"></p>
    <div class="detail-deck">Adding to: <strong>${escape(state.draft.name)}</strong>${state.dirty ? ' · unsaved changes' : ''}</div>
    <div class="detail-add"><label class="sr-only" for="add-section">Deck section</label><select id="add-section">${SECTIONS.map(s => `<option value="${s}" ${s === defaultSection ? 'selected' : ''} ${s === 'main' && isExtra(card) || s === 'extra' && !isExtra(card) ? 'disabled' : ''}>${sectionName(s)} Deck</option>`).join('')}</select><button class="primary" data-action="add-card" ${!supported ? 'disabled' : ''}>${supported ? 'Add to Deck' : blocked(card)?edisonLimit(card)?'At limit':'Unavailable':'Not supported'}</button></div></section>`, 'detail-body');
}
function deckPickerOptions() {
  const decks = [state.draft, ...state.decks.filter(deck => deck.id !== state.draft.id)];
  return decks.map(deck => `<option value="${escape(deck.id)}" ${deck.id === state.draft.id ? 'selected' : ''}>${escape(deck.name)}${deck.id === state.draft.id && state.dirty ? ' · unsaved' : ''}</option>`).join('');
}
function renderDeck() {
  gridObserver?.disconnect();
  main.innerHTML = `<section class="screen card-workspace deck-screen" aria-label="Deck Builder">
    <div class="deck-switch-row"><label class="sr-only" for="deck-picker">Current deck · switch saved decks</label><select id="deck-picker">${deckPickerOptions()}</select><span class="deck-state" role="status"></span><button class="icon-button" data-action="new-deck" aria-label="Create a new deck">${icon('plus')}</button><button class="primary" data-action="${Number.isInteger(duelDesign)?'return-solo':'save-deck'}">${Number.isInteger(duelDesign)?'Save & return':'Save'}</button><button class="icon-button" data-action="deck-options" aria-label="Deck options: rename, saved decks, rules, import and export" aria-haspopup="dialog">⋯</button></div>
    <div class="builder-panels">
      <section class="builder-deck-panel" aria-label="Your deck"><h2 class="sr-only">Your deck</h2><div class="builder-panel-heading"><label class="deck-query">${icon('search')}<span class="sr-only">Search this deck</span><input id="deck-query" type="search" placeholder="Search your deck…" value="${escape(deckView.query)}" autocomplete="off"></label><button data-action="deck-view-filters" aria-label="Filter and sort your deck">${icon('filter')}</button></div>
        <div class="deck-tabs" aria-label="Visible deck section">${SECTIONS.map(section => `<button data-section="${section}" aria-pressed="${state.section === section}">${sectionName(section)} <span data-section-count="${section}"></span></button>`).join('')}</div>
        <div class="deck-list deck-tray" aria-label="Scrollable ${sectionName(state.section)} Deck" tabindex="0"></div>
        <div class="deck-view-summary" role="status"></div>
      </section>
      <section class="builder-archive-panel" aria-label="Card archive"><h2 class="sr-only">Card archive</h2>${searchControls()}<div class="archive-panel" id="archive-panel" aria-label="Scrollable cards to add to your deck" tabindex="0"></div><div class="result-meta" id="result-meta" role="status"></div></section>
    </div>
  </section>`;
  $('#card-search').addEventListener('input', event => { state.filters.query = event.target.value; updateArchive(); });
  $('#deck-query').addEventListener('input', event => { deckView.query=event.target.value; refreshDeckWorkspace({resetTray:true}); });
  refreshDeckWorkspace();
  updateArchive();
}
function refreshDeckWorkspace({ resetTray = false } = {}) {
  if (state.route !== 'decks' || !$('.deck-tray')) { if (state.route === 'archive') renderGrid(); return; }
  const tray = $('.deck-tray'), scrollLeft = resetTray ? 0 : tray.scrollLeft, scrollTop = resetTray ? 0 : tray.scrollTop;
  const focused = tray.contains(document.activeElement) ? document.activeElement : null;
  const focusedAction = focused?.dataset.quickAdd ? 'quick-add' : focused?.dataset.quickRemove ? 'quick-remove' : focused?.dataset.card ? 'card' : null;
  const focusedId = focusedAction ? focused.getAttribute('data-' + focusedAction) : null;
  const counts = totals(state.draft), warnings = deckWarnings(state.draft);
  const formatIssues=format===EDISON?edisonWarnings(state.draft):[];
  const copyWarning = warnings.find(w => w.startsWith('Copy limit'));
  $('#deck-picker').innerHTML = deckPickerOptions();
  const status = $('.deck-state');
  status.textContent = state.storageError ? 'Storage unavailable · export a backup' : formatIssues.length?formatIssues[0]:copyWarning ? 'Review same-name copy limits' : warnings.some(w => w.includes('release-year')) ? 'Review cards outside this release year' : warnings.some(w => w.includes('disabled')) ? 'Review disabled mechanics in Deck options' : state.dirty ? 'Unsaved changes' : state.decks.some(deck => deck.id === state.draft.id) ? 'Saved on this device' : 'New deck · tap Save to keep it';
  status.classList.toggle('restricted', !!formatIssues.length || Boolean(copyWarning) || warnings.some(w => w.includes('disabled') || w.includes('release-year')) || Boolean(state.storageError));
  SECTIONS.forEach(section => {
    $(`[data-section-count="${section}"]`).textContent = `${counts[section]}/${LIMITS[section]}`;
    $(`[data-section="${section}"]`).setAttribute('aria-pressed', state.section === section);
  });
  tray.setAttribute('aria-label', `Scrollable ${sectionName(state.section)} Deck · card names, quantities and controls`);
  const allEntries = state.draft.sections[state.section];
  const entries = visibleDeckEntries(allEntries,deckView);
  const visibleCopies=entries.reduce((sum,entry)=>sum+entry.quantity,0);
  $('.deck-view-summary').textContent=`${copyWarning?'Copy limit exceeded · ':''}${visibleCopies} of ${counts[state.section]} cards · ${entries.length} unique · ${sectionName(state.section)} Deck${state.storageError?' · Storage unavailable':state.dirty?' · Unsaved':''}`;
  $('.deck-view-summary').title=formatIssues.join(' • ')||copyWarning||'';
  tray.classList.toggle('is-empty', !entries.length);
  const content = entries.length ? entries.map(entry => `<article class="tray-card" data-kind="${cardAccent(entry.card)}" data-deck-card="${entry.card.id}" data-render-key="deck:${entry.card.id}"><button class="deck-inspect" data-card="${entry.card.id}" aria-label="Inspect ${escape(entry.card.name)}">${imageTag(entry.card, true)}<strong>${escape(entry.card.name)}</strong></button>${quickControls(entry.card, state.section, true)}</article>`).join('') : `<div class="tray-empty">${icon('deck')}<span><strong>${allEntries.length?'No matching cards':sectionName(state.section)+' Deck is empty'}</strong><small>${allEntries.length?'Try another search or show all cards.':state.section === 'extra' ? 'Fusion, Synchro, Xyz, and Link monsters' : state.section === 'side' ? 'Keep alternate options here' : 'Tap + on a card in the archive beside your deck'}</small>${allEntries.length?'<button data-action="reset-deck-view">Show all cards</button>':''}</span></div>`;
  patchContent(tray,content);
  tray.scrollLeft = scrollLeft; tray.scrollTop = scrollTop;
  if (focusedAction) {
    const replacement = $(`[data-${focusedAction}="${focusedId}"]`, tray);
    if (replacement && !replacement.disabled) replacement.focus({ preventScroll: true });
  }
  renderGrid();
}
function showDeckViewFilters() {
  showDialog(`${dialogHeader('Organize your deck view')}<div class="deck-view-filters">${radioGroup({name:'deck-category',id:'deck-category',title:'Show',value:deckView.category,values:['All','Monster','Spell','Trap'].map(v=>[v,v==='All'?'All cards':v+'s'])})}${radioGroup({name:'deck-sort',id:'deck-sort',title:'Order',value:deckView.sort,mode:'choice',values:[['type','Card type'],['az','Name A–Z'],['atk','Highest ATK'],['def','Highest DEF'],['level','Highest Level / Rank']]})}</div><p>View settings keep the saved deck order intact.</p><div class="dialog-actions"><button data-action="reset-deck-view">Reset view</button><button class="primary" data-action="close">Done</button></div>`,'deck-view-filter-body');
  mountChoices(modal);
  for(const [name,key] of [['deck-category','category'],['deck-sort','sort']])modal.querySelectorAll(`[name="${name}"]`).forEach(input=>input.onchange=()=>{deckView[key]=radioValue(modal,name);refreshDeckWorkspace({resetTray:true});});
}
function showDeckOptions() {
  showDialog(`${dialogHeader('Deck options')}<p>${escape(state.draft.name)} · ${state.dirty ? 'unsaved changes' : 'current deck'}</p><button class="menu-item" data-action="rename">${icon('edit')}<span>Rename deck</span></button><button class="menu-item" data-action="open-decks">${icon('deck')}<span>Manage saved decks<small>Open or delete saved decks</small></span></button><button class="menu-item" data-action="rules">${icon('rules')}<span>Rules / Format<small>Summoning mechanic restrictions</small></span></button><button class="menu-item" data-action="backups">${icon('backup')}<span>Import / Export<small>JSON and YDK backups</small></span></button><button class="menu-item" data-action="app-info">${icon('info')}<span>App menu<small>Settings, install help and credits</small></span></button>`, 'menu-body');
}
function changeCardQuantity(cardId, section, remove = false) {
  const card = state.cardIndex.get(cardId) || SECTIONS.flatMap(s => state.draft.sections[s]).find(entry => entry.card.id === cardId)?.card;
  if (!card) return;
  try {
    if (remove && !sectionCopies(card, section)) return;
    if(!remove)checkAddition(card);
    state.draft = remove ? removeCard(state.draft, cardId, section) : addCard(state.draft, card, section);
    state.dirty = true;
    refreshDeckWorkspace();
    $('#card-announcement').textContent = `${card.name}: ${sectionCopies(card, section)} copies in ${sectionName(section)} Deck.`;
  } catch (error) { toast(error.message, true); }
}
function confirmReplace(callback) {
  if (!state.dirty) { callback(); return; }
  showDialog(`${dialogHeader('Keep your changes?')}<p>Your current deck has unsaved changes. Save it before opening another deck.</p><div class="dialog-actions"><button data-action="close">Keep editing</button><button id="discard-draft" class="danger">Discard changes</button><button id="save-before-open" class="primary">Save & continue</button></div>`);
  $('#discard-draft').onclick = () => { closeDialog(); callback(); };
  $('#save-before-open').onclick = () => { if (persistDeck()) { closeDialog(); callback(); } };
}
function showNameDialog(rename = false) {
  const show = () => {
    showDialog(`${dialogHeader(rename ? 'Rename your deck' : 'A new strategy')}<form id="deck-name-form"><label for="deck-name">Deck name<input id="deck-name" name="name" placeholder="e.g. Blue-Eyes workshop" value="${rename ? escape(state.draft.name) : ''}" maxlength="60" required autocomplete="off"></label><p class="inline-error" id="name-error" role="alert"></p><div class="dialog-actions" style="margin-top:16px"><button type="button" data-action="close">Cancel</button><button class="primary" type="submit">${rename ? 'Rename' : 'Create deck'}</button></div></form>`);
    $('#deck-name').focus();
    $('#deck-name-form').onsubmit = event => {
      event.preventDefault();
      try {
        const name = validName($('#deck-name').value);
        state.draft = rename ? { ...state.draft, name } : createDeck(name);
        state.dirty = true; state.section = 'main'; closeDialog(); navigate('decks', false);
        toast(rename ? 'Deck renamed. Tap Save deck to keep the change.' : 'Deck created. Find cards to start building.');
      } catch (error) { $('#name-error').textContent = error.message; }
    };
  };
  if (rename) show(); else confirmReplace(show);
}
function persistDeck() {
  try {
    if (state.storageError) throw new Error('Deck storage is unavailable. Export a JSON backup from Import / Export.');
    state.decks = saveDeck(localStorage, state.draft);
    state.draft = structuredClone(state.decks.find(d => d.id === state.draft.id)); state.dirty = false;
    if (state.route === 'decks') refreshDeckWorkspace();
    toast('Deck saved on this device.'); return true;
  } catch (error) { toast(error.message || 'Could not save. Export a JSON backup.', true); return false; }
}
function showSavedDecks() {
  showDialog(`${dialogHeader('Your saved decks')}<p>Stored in this browser on this device.</p><div class="saved-list">${state.decks.length ? state.decks.map(d => `<div class="saved-row"><button data-open-deck="${escape(d.id)}"><strong>${escape(d.name)}</strong><small>${SECTIONS.map(s => sectionName(s) + ' ' + totals(d)[s]).join(' · ')}</small></button><button class="icon-button" data-delete-deck="${escape(d.id)}" aria-label="Delete ${escape(d.name)}">${icon('trash')}</button></div>`).join('') : '<div class="empty-state"><p>No saved decks yet. Build a deck and tap Save deck.</p></div>'}</div><button class="primary" data-action="new-deck">Create a new deck</button>`);
}
function openDeck(id) {
  const deck = state.decks.find(d => d.id === id);
  if (!deck) return;
  confirmReplace(() => { state.draft = structuredClone(deck); state.dirty = false; state.section = 'main'; closeDialog(); navigate('decks'); toast('Opened ' + deck.name); });
}
function deleteDeck(id) {
  const deck = state.decks.find(d => d.id === id);
  if (!deck) return;
  showDialog(`${dialogHeader('Delete saved deck?')}<p>Delete “${escape(deck.name)}” from this device? ${state.draft.id===id&&state.dirty?'Its unsaved edits will also be removed. ':''}Your other saved decks stay available.</p><div class="dialog-actions"><button data-action="open-decks">Keep deck</button><button class="danger" id="confirm-delete">Delete deck</button></div>`);
  $('#confirm-delete').onclick = () => {
    try {
      const previousIndex=state.decks.findIndex(deck=>deck.id===id);
      const next=deleteSavedDeck(localStorage,id);
      state.decks=next;
      if(state.draft.id===id){
        state.draft=next.length?structuredClone(next[Math.min(previousIndex,next.length-1)]):createDeck();
        state.dirty=false; state.section='main'; deckView.query=''; deckView.category='All';
      }
      if (state.route === 'decks') renderDeck();
      showSavedDecks(); toast('Saved deck deleted.');
    } catch { toast('Could not delete from browser storage.', true); }
  };
}
function showRules() {
  showDialog(`${dialogHeader('Rules / Format')}<p>Choose which summoning mechanics this deck allows.</p><div class="button-row"><button data-preset="all">All mechanics</button><button data-preset="pre">Pre-Synchro</button></div><div class="mechanic-list">${MECHANICS.map(m=>permissionGroup(m,m,state.draft.mechanics[m])).join('')}</div><details class="rules-help"><summary>About mechanic restrictions</summary><p>These are mechanic restrictions, not historical release-date formats. Pre-Synchro enables Fusion only. The selected play format applies its own copy limits. Solo validates supported cards separately.</p><p>Existing cards stay in your deck; disabled mechanics are flagged for review.</p></details><div class="dialog-actions"><button data-action="close">Cancel</button><button class="primary" id="apply-rules">Apply to deck</button></div>`,'rules-body');
  mountChoices(modal);
  $('#apply-rules').onclick = () => {
    state.draft.mechanics = Object.fromEntries(MECHANICS.map(m => [m, radioValue(modal,m)==='allow']));
    state.dirty = true; closeDialog(); if (state.route === 'decks') refreshDeckWorkspace(); toast('Mechanic restrictions updated. Tap Save deck to keep them.');
  };
}
function download(content, filename, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Backup prepared: ' + filename);
}
function showBackups() {
  showDialog(`${dialogHeader('Deck backups')}<p>Export your current deck, including unsaved edits. Import opens a new deck copy; tap Save deck to keep it.</p><div class="button-row"><button data-action="export-json">Export JSON</button><button data-action="export-ydk">Export YDK</button></div><p class="help-note">JSON includes card details and mechanic settings. YDK stores card IDs and sections; importing it needs a loaded archive and uses All mechanics.</p><button class="primary" data-action="import">Import JSON or YDK</button><p>Keep a backup before clearing browser data or moving to another device. Private browsing may not retain decks.</p>`, 'backup-body');
}
async function handleImport(file) {
  if (!file) return;
  try {
    if (file.size > 2000000) throw new Error('Choose a deck backup smaller than 2 MB.');
    const text = await file.text();
    let imported;
    if (/\.ydk$/i.test(file.name)) {
      if (state.cardStatus !== 'ready') throw new Error('Load the card archive before importing a YDK file.');
      imported = importYDK(text, state.cards, file.name.replace(/\.ydk$/i, '').slice(0, 60) || 'Imported deck');
    } else {
      const parsed = JSON.parse(text);
      if (parsed.version === 1 && Array.isArray(parsed.decks)) {
        if (parsed.decks.length > 500) throw new Error('This backup contains too many decks.');
        const copies = parsed.decks.map(value => ({ ...hydrateDeckDates(validateDeck(value), state.cardIndex), id: crypto.randomUUID() }));
        if (!copies.length) throw new Error('This backup contains no saved decks.');
        if (state.storageError) throw new Error('Browser storage is unavailable. Import a single-deck backup to edit it for this session.');
        confirmReplace(() => {
          try {
            const next = mergeSavedDecks(localStorage,copies,Array.isArray(parsed.rejectedDecks)?parsed.rejectedDecks:[]);
            state.decks = next; state.draft = structuredClone(copies[0]); state.dirty = false; state.section = 'main';
            closeDialog(); navigate('decks'); toast(`Restored ${copies.length} deck${copies.length === 1 ? '' : 's'} as new copies.`);
          } catch { toast('Could not restore decks to browser storage. Existing decks were kept.', true); }
        });
        return;
      }
      imported = importJSON(text);
    }
    imported.id = crypto.randomUUID();
    confirmReplace(() => { state.draft = hydrateDeckDates(imported, state.cardIndex); state.dirty = true; state.section = 'main'; closeDialog(); navigate('decks'); toast('Deck imported. Tap Save deck to keep this copy.'); });
  } catch (error) { toast(error.message || 'This backup could not be imported.', true); }
  finally { $('#import-file').value = ''; }
}
function renderMultiplayer() {
  main.innerHTML = `<section class="screen placeholder-screen" aria-label="Multiplayer coming soon"><div class="placeholder-art">${icon('people')}</div><span class="pill gold">COMING IN A LATER PHASE</span><h1>A duel. A direct connection.</h1><p>Direct peer-to-peer duels are planned, without requiring a dedicated game server. Practice against the local AI in Solo Duel while connections are being built.</p><div class="preview-panel"><div class="button-row"><button disabled>Create room</button><button disabled>Join room</button></div><label for="room-code">Room code · preview only<input id="room-code" placeholder="— — — — — —" maxlength="6" disabled aria-label="Room code preview, coming soon"></label><small>Rooms and connections are not active in v${VERSION}.</small></div><button class="primary" data-route="solo">Play Solo Duel</button><small class="muted">Functionality testing release · v${VERSION}</small></section>`;
}
let installPrompt;
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
window.addEventListener('appinstalled', () => { installPrompt = null; toast('Duel Atlas added to your home screen.'); });
function showMenu() {
  showDialog(`${dialogHeader('Duel Atlas')}<p>Duel Atlas · v${VERSION}<br>Card archive and Solo Duel</p><button class="menu-item" data-action="install">${icon('backup')}<span>Install Duel Atlas<small>Use the app offline</small></span></button><button class="menu-item" data-action="settings">${icon('filter')}<span>App settings<small>Layout, text size and offline data</small></span></button><button class="menu-item" data-action="about">${icon('info')}<span>About this release<small>Scope, card data, and credits</small></span></button><button class="menu-item" data-route="solo">${icon('solo')}<span>Solo Duel<small>${ERA_YEAR} card pool · local AI</small></span></button>`, 'menu-body');
}
function showInstall() {
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  showDialog(`${dialogHeader('Install Duel Atlas')}<p>${installed ? 'Duel Atlas is already running as an installed app.' : 'Install from your browser to launch the game in its own window.'}</p><div class="help-note install-instructions"><div><strong>Desktop</strong><br>Look for Install in your browser’s address bar or app menu.</div><div><strong>iPhone / iPad · Safari</strong><br>Tap Share, then Add to Home Screen.</div><div><strong>Android · Chrome</strong><br>Open the browser menu, then Install app or Add to Home screen.</div></div><p>Once you’ve opened the archive online, cached card data and saved decks work offline. Card images become available offline as you view them.</p><div class="dialog-actions">${installPrompt ? '<button class="primary" id="install-now">Install Duel Atlas</button>' : ''}<button data-action="close">Got it</button></div>`, 'install-body');
  if ($('#install-now')) $('#install-now').onclick = async () => { await installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; showInstall(); };
}
function showSettings(inDuel=false) {
  const storage=`<section class="settings-card">
    <h3>Cards &amp; storage</h3><p>${state.decks.length} saved deck${state.decks.length===1?'':'s'} · Daily archive refresh</p>
    <button data-action="refresh-settings">Refresh archive</button>
    <button data-action="repair-pack">Repair offline Solo pack</button>
    <button data-action="backup-all">Back up all decks</button>
    ${state.storageWarning?`<p class="inline-error">${escape(state.storageWarning)}</p>`:''}
    ${state.storageError?'<p class="inline-error">Storage unavailable. Back up your data before clearing the browser.</p>':''}
  </section>`;
  showDialog(`${dialogHeader(inDuel?'Display settings':'App settings')}
    <div class="settings-scroll">${display.controls()}${inDuel?'':storage}</div>
    <div class="dialog-actions"><button class="primary" data-action="${inDuel?'duel-settings':'close'}">${inDuel?'Back to duel settings':'Done'}</button></div>`,'settings-body');
  display.bind();
}
function showAbout() {
  showDialog(`${dialogHeader('About Duel Atlas')}<span class="pill gold">v${VERSION} · SOLO LAB</span><p>Explore the full archive, build local decks and play Solo with the supported ${ERA_YEAR} TCG pool. Multiplayer is coming later.</p><p>Edison uses the April 2010 card pool and historical rules. Lab keeps the modern rules option. Open Solo → Rules & cards for supported cards and limits.</p><p>Data and official card art: <a href="https://ygoprodeck.com/api-guide/" target="_blank" rel="noopener noreferrer">YGOPRODeck</a>. An independent fan app, unaffiliated with Konami. Card names and images belong to their rights holders; Duel Atlas branding is original.</p><p>Rules powered by <a href="https://github.com/n1xx1/ocgcore-wasm">ocgcore-wasm</a>, <a href="https://github.com/edo9300/ygopro-core">EDOPro</a> and <a href="https://github.com/ProjectIgnis/CardScripts">Project Ignis</a>. <a href="./assets/rules/THIRD_PARTY_NOTICES.md">Licenses & source</a>.</p><button data-action="close">Done</button>`, 'about-body');
}

const actions = {
 format:showFormat,'use-edison':()=>setFormat(EDISON),'use-lab':()=>setFormat('lab'),
 'return-solo': () => { if (persistDeck()) { solo.setDesignedDeck(duelDesign, state.draft.id); duelDesign = null; navigate('solo'); } },
 close: closeDialog, filters: showFilters, retry: () => requestArchive(true),
 'clear-search': () => { state.filters.query = ''; $('#card-search').value = ''; updateArchive(); $('#card-search').focus(); },
 'all-years': () => { state.draft.releaseStartYear=null; state.draft.releaseYear=null; state.dirty=true; closeDialog(); if(state.route==='decks')renderDeck();else renderArchive(); },
 'reset-filters': () => { if(state.draft.releaseStartYear!=null||state.draft.releaseBasis!=='tcg')state.dirty=true;state.draft.releaseStartYear=null;state.draft.releaseBasis='tcg';Object.assign(state.filters, { query: '', category: 'All', attribute: '', race: '', subtype: '', mechanic: '', spellTrapType: '', sort: 'az' }); if (state.draft.releaseYear !== null) { state.draft.releaseYear = null; state.dirty = true; } closeDialog(); if (state.route === 'decks') renderDeck(); else renderArchive(); },
 'add-card': () => {
    try {
      const section = $('#add-section').value;
      const card=state.cardIndex.get(detailCard.id)||detailCard;
      checkAddition(card);
      state.draft = addCard(state.draft, card, section); state.dirty = true;
      $('#detail-error').textContent = '';
      if(blocked(card)){
        const add=modal.querySelector('[data-action="add-card"]');
        add.disabled=true;
        add.textContent='At limit';
      }
      $('.detail-deck').textContent = `Adding to: ${state.draft.name} · unsaved changes`;
      toast(`${detailCard.name} added to ${sectionName(section)} Deck.`);
      refreshDeckWorkspace();
    } catch (error) { $('#detail-error').textContent = error.message; }
 },
 rename: () => showNameDialog(true), 'new-deck': () => showNameDialog(false), 'save-deck': persistDeck, 'open-decks': showSavedDecks,
 'reset-deck-view': () => { deckView.query=''; deckView.category='All'; $('#deck-query').value=''; if($('#deck-category')){modal.querySelector('[name="deck-category"][value="All"]').checked=true;paintChoices(modal);} refreshDeckWorkspace({resetTray:true}); },
 'app-info':showMenu, rules: showRules, backups: showBackups, 'deck-options': showDeckOptions, 'deck-view-filters':showDeckViewFilters, 'find-cards': () => { navigate('decks'); $('#card-search').focus({ preventScroll: true }); },
 'export-json': () => download(exportJSON(state.draft), safeFilename() + '.json'),
 'export-ydk': () => download(exportYDK(state.draft), safeFilename() + '.ydk', 'text/plain'),
 import: () => $('#import-file').click(), install: showInstall, settings: ()=>showSettings(), about: showAbout,
 'display-duel':()=>showSettings(true),'duel-settings':()=>solo.duelMenu(),
 fullscreen:()=>display.fullscreen(),
 'repair-pack':async()=>{
   const worker=(await navigator.serviceWorker?.getRegistration())?.active;
   if(!worker){toast('Offline installation unavailable. Reconnect and reload the game.',true);return;}
   closeDialog();toast('Checking offline Solo files…');worker.postMessage({type:'repair-pack'});
 },
 'refresh-settings': () => { closeDialog(); navigate('archive'); requestArchive(true); },
 'backup-all': () => {
   try { download(JSON.stringify({ version: 1, ...(state.storageError?{decks:[],rawStorage:localStorage.getItem(STORAGE_KEY)}:readDeckStore(localStorage)) }, null, 2), 'duel-atlas-all-decks.json'); }
   catch { toast('Saved data is not accessible in this browser.', true); }
 }
};
function safeFilename() { return state.draft.name.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'duel-atlas-deck'; }
document.addEventListener('click', event => {
  const target = event.target.closest('button, a[data-route]');
  if (!target || target.disabled) return;
  if (target.dataset.route) { event.preventDefault(); navigate(target.dataset.route); return; }
  if (target.dataset.action) { actions[target.dataset.action]?.(); return; }
  if (target.dataset.category) { state.filters.category = target.dataset.category; document.querySelectorAll('[data-category]').forEach(b => b.setAttribute('aria-pressed', b === target)); updateArchive(); return; }
  if (target.dataset.section) { state.section = target.dataset.section; refreshDeckWorkspace({ resetTray: true }); updateArchive(); return; }
  if (target.dataset.card) {
    const id = Number(target.dataset.card);
    const card = state.cardIndex.get(id) || SECTIONS.flatMap(s => state.draft.sections[s]).find(e => e.card.id === id)?.card;
    if (card) inspectCard(card); return;
  }
  if (target.dataset.quickAdd || target.dataset.quickRemove) {
    changeCardQuantity(Number(target.dataset.quickAdd || target.dataset.quickRemove), target.dataset.targetSection, Boolean(target.dataset.quickRemove));
    return;
  }
  if (target.dataset.openDeck) { openDeck(target.dataset.openDeck); return; }
  if (target.dataset.deleteDeck) { deleteDeck(target.dataset.deleteDeck); return; }
  if (target.dataset.preset) { MECHANICS.forEach(m => {const value=target.dataset.preset === 'all' || m === 'Fusion'?'allow':'block';modal.querySelector(`input[name="${m}"][value="${value}"]`).checked=true;});paintChoices(modal); }
});
main.addEventListener('change', event => {
  if (event.target.id !== 'deck-picker') return;
  const id = event.target.value;
  event.target.value = state.draft.id;
  if (id !== state.draft.id) openDeck(id);
});
$('#app-menu').onclick = showMenu;
$('#display-shortcut')?.addEventListener('click',()=>showSettings());
$('#import-file').onchange = event => handleImport(event.target.files[0]);
window.addEventListener('hashchange', () => { const route = location.hash.slice(1); if (route !== state.route) navigate(route); });
window.addEventListener('beforeunload', event => { solo.persistRecovery();if (state.dirty||solo.hasLiveMatch()) { event.preventDefault(); event.returnValue = ''; } });
document.querySelectorAll('[data-icon]').forEach(element => element.innerHTML = icon(element.dataset.icon));
navigate(location.hash.slice(1) || 'home', false);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener?.('message',event=>{
    if(event.data?.type==='atlas-pack'&&!solo.hasLiveMatch()){
      toast(event.data.message);
      $('#toast').dataset.pack='true';
    }
  });
  navigator.serviceWorker.register('./sw.js').catch(() => toast('Offline app installation is unavailable in this browser session.', true));
}
// Exposed only as an ES module export for DOM integration tests; no global debug API.
export { state, navigate, requestArchive };
