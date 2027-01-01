// Real Chromium checks for controls clipped by the viewport or a menu panel.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4175',output='ui-checks';
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:'4175'},stdio:'pipe'});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Preview server exited: '+code)));});
await mkdir(output,{recursive:true});
let browser,page;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const raw=[...JSON.parse(await readFile('tests/jar-graphics-fixtures.json')).data,...JSON.parse(await readFile('tests/chain-feedback-fixtures.json')).data,...JSON.parse(await readFile('tests/mechanics-audit-fixtures.json')).data,...JSON.parse(await readFile('tests/rules-fixtures.json')).data,...JSON.parse(await readFile('tests/audit-fixtures.json')).data,...JSON.parse(await readFile('tests/level-up-fixtures.json')).data,...JSON.parse(await readFile('tests/era2006-fixtures.json')).data.filter(c=>['Alien Grey','Clock Tower Prison','Cyber Dragon','Elemental HERO Neos'].includes(c.name))];
 raw.push(...JSON.parse(await readFile('tests/era2010-fixtures.json')).data.filter(c=>['Stardust Dragon','Flamvell Magician','Junk Synchron','Effect Veiler'].includes(c.name)));
 const cards=[...new Map(raw.map(c=>[c.id,{...c,card_sets:[{set_name:'Layout test set'}]}])).values()].map(c=>({...c,card_images:raw.find(source=>source.id===c.id&&source.card_images?.[0]?.image_url)?.card_images||c.card_images}));
 async function visibleControls(selector){
  const clipped=await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').flatMap(node=>{
   const rect=node.getBoundingClientRect(),pad=1.5;
   if(rect.width<1||rect.height<1)return ['Zero size: '+node.outerHTML.slice(0,100)];
   if(rect.left < -pad||rect.top < -pad||rect.right>innerWidth+pad||rect.bottom>innerHeight+pad)return ['Outside viewport: '+node.textContent.trim()+' '+JSON.stringify({x:rect.x,y:rect.y,width:rect.width,height:rect.height,viewport:[innerWidth,innerHeight]})];
   for(let parent=node.parentElement;parent;parent=parent.parentElement){
    const css=getComputedStyle(parent);if(!/(hidden|clip|auto|scroll)/.test(css.overflowX+' '+css.overflowY))continue;
    const bounds=parent.getBoundingClientRect();
    if(rect.left<bounds.left-pad||rect.right>bounds.right+pad||rect.top<bounds.top-pad||rect.bottom>bounds.bottom+pad)return ['Clipped in '+parent.className+': '+node.textContent.trim()];
   }
   return [];
  }));
  assert.deepEqual(clipped,[],`All ${selector} controls must be visible`);
 }
 async function checkQuantityTargets(selector){
  const issues=await page.locator(selector).evaluateAll(buttons=>buttons.flatMap(button=>{
   if(!button.getClientRects().length)return [];
   const r=button.getBoundingClientRect(),tile=button.closest('.tray-card,.card-tile'),t=tile.getBoundingClientRect();
   const available=tile.clientWidth;
   const min=available>=100?43:Math.min(32,Math.max(24,available*.38-1));
   if(Math.min(r.width,r.height)<min||r.left<t.left||r.right>t.right)return ['size '+t.width+' '+r.width+' '+r.height];
   const panel=tile.closest('.deck-tray,#archive-panel').getBoundingClientRect();
   if(button.disabled||r.left<panel.left||r.right>panel.right||r.top<panel.top||r.bottom>panel.bottom)return [];
   return [[.25,.25],[.75,.75]].every(([x,y])=>button.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)))?[]:['obscured '+button.outerHTML.slice(0,85)];
  }));
  assert.deepEqual(issues,[],'Quantity controls fit their tiles and receive taps');
 }
 async function chooseRadio(selector,value){
  const input=selector.startsWith('#release-')?page.locator(`${selector} input[value="${value}"]`):page.locator(`${selector}[value="${value}"]`);
  const pane=await input.evaluate(n=>n.closest('.choice-pane')?.id);
  if(pane)await page.locator(`[data-choice-panel="${pane}"]`).click();
  await input.locator('..').scrollIntoViewIfNeeded();await input.check();
 }
 async function choiceControls(form){
  assert.equal(await page.locator(`${form} select`).count(),0,'Restriction controls are native radios');
  const nav=page.locator(`${form} .choice-nav button:visible`);
  for(let i=0;i<await nav.count();i++){
   await nav.nth(i).scrollIntoViewIfNeeded();await nav.nth(i).evaluate(n=>n.dataset.layoutCheck='true');await visibleControls('[data-layout-check]');await nav.nth(i).evaluate(n=>delete n.dataset.layoutCheck);
  }
  await visibleControls(`${form} .dialog-actions button`);
  const cards=page.locator(`${form} .choice-pane:not([hidden]):visible .radio-card`);
  for(let i=0;i<await cards.count();i++){await cards.nth(i).scrollIntoViewIfNeeded();await cards.nth(i).evaluate(n=>n.dataset.layoutCheck='true');await visibleControls('[data-layout-check]');await cards.nth(i).evaluate(n=>delete n.dataset.layoutCheck);}
  await page.locator(`${form} .choice-nav:visible,${form} .choice-pane:visible`).evaluateAll(nodes=>nodes.forEach(n=>n.scrollTop=0));
 }
 async function fittedShell(){
  await page.waitForFunction(()=>{
    const root=document.documentElement;
    if(!root.dataset.display)return true; // Static first paint, before the module loads.
    const desktop=matchMedia('(pointer:fine)').matches&&innerWidth>=700&&innerHeight>=530;
    return (root.dataset.display==='desktop')===desktop&&(!desktop||
      root.style.getPropertyValue('--desk-width')===innerWidth+'px'&&root.style.getPropertyValue('--desk-height')===innerHeight+'px');
  });
  const fit=await page.locator('.app-shell').evaluate(shell=>{const r=shell.getBoundingClientRect();return {upright:document.documentElement.dataset.display==='desktop',left:r.left,top:r.top,width:r.width,height:r.height,logicalWidth:shell.clientWidth,logicalHeight:shell.clientHeight,viewportWidth:innerWidth,viewportHeight:innerHeight};});
  for(const [actual,expected] of [[fit.left,0],[fit.top,0],[fit.width,fit.viewportWidth],[fit.height,fit.viewportHeight],[fit.logicalWidth,fit.upright?fit.viewportWidth:Math.max(fit.viewportWidth,fit.viewportHeight)],[fit.logicalHeight,fit.upright?fit.viewportHeight:Math.min(fit.viewportWidth,fit.viewportHeight)]])assert.ok(Math.abs(actual-expected)<2,JSON.stringify(fit));
 }
 async function capture(name){await page.locator('#modal img').evaluateAll(nodes=>Promise.all(nodes.map(img=>img.decode().catch(()=>{}))));await page.screenshot({path:`${output}/${name}.png`});}
 for(const [width,height] of [[844,390],[667,375],[568,320],[740,360],[390,844],[320,568],[1280,720],[1024,768]]){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});page=await context.newPage();
  // Keep this small fixture deterministic. Real pack + SW installation are
  // exercised separately in the offline lifecycle test.
  await page.route('**/assets/solo/catalog.json',route=>route.fulfill({status:404}));
  await page.route('**/db.ygoprodeck.com/api/**',route=>route.fulfill({json:route.request().url().includes('cardsets.php')?[{set_name:'Layout test set',tcg_date:'2003-01-01'}]:{data:cards}}));
  await page.route('**/images.ygoprodeck.com/**',route=>route.abort());
  await page.addInitScript(()=>{localStorage.setItem('duel-atlas.format.v1','lab');localStorage.setItem('duel-atlas.response.v1','ask');});
  await page.addInitScript(()=>localStorage.setItem('duel-atlas.solo-config.v1',JSON.stringify({animations:false,aiSpeed:'deliberate',first:'you'})));
  // Delay the app module: orientation and scale must already fit on first paint.
  let release;const bootGate=new Promise(resolve=>release=resolve);
  await page.route('**/src/app.js',route=>bootGate.then(()=>route.continue()));
  await page.goto(origin,{waitUntil:'commit'});await page.waitForFunction(()=>document.querySelector('.app-shell')&&getComputedStyle(document.querySelector('.app-shell')).position==='fixed');
  await fittedShell();release();await page.waitForFunction(()=>document.querySelector('.home-status')?.textContent.includes('cards'));await fittedShell();
  await page.setViewportSize({width:height,height:width});await fittedShell();
  await page.setViewportSize({width,height});await fittedShell();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await fittedShell();
  await visibleControls('.home button,.bottom-nav button,#app-menu');await page.waitForSelector('.card-showcase.has-art');await page.waitForTimeout(1700);await capture(`home-${width}x${height}`);
  await page.locator('[data-showcase-pause]').click();assert.equal(await page.locator('[data-showcase-pause]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-showcase-next]').click();await page.waitForFunction(()=>document.querySelector('.card-showcase').dataset.card==='dark-magician');await page.waitForTimeout(1700);await capture(`home-next-${width}x${height}`);
  await page.locator('#display-shortcut').click();await visibleControls('.settings-body .dialog-header h2,.settings-body .dialog-header button,.settings-body .dialog-actions button');
  await capture(`display-${width}x${height}`);await page.locator('.settings-body .dialog-actions button').click();
  await page.locator('.bottom-nav [data-route="archive"]').click();
  await page.locator('.archive-screen .card-tile').first().waitFor();await fittedShell();
  assert.equal(await page.locator('.topbar').isVisible(),false,'Archive removes the app header');
  await visibleControls('.archive-toolbar button,#card-search,.result-meta button');
  assert.ok(await page.locator('#archive-panel').evaluate(e=>e.clientHeight/Math.min(innerWidth,innerHeight)>.65),'Archive dedicates most of the screen height to cards');
  await checkQuantityTargets('.archive-screen .quick-controls button');
  assert.ok(await page.locator('.archive-screen .card-inspect').first().evaluate(n=>n.querySelector('img,.image-fallback').getBoundingClientRect().height/n.getBoundingClientRect().height>.75),'Archive tiles prioritize card art');
  const completeArchiveCards=await page.locator('#archive-panel').evaluate(panel=>{const p=panel.getBoundingClientRect();return [...panel.querySelectorAll('.card-tile')].filter(n=>{const r=n.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right+1&&r.top>=p.top&&r.bottom<=p.bottom+1;}).length;});
  assert.ok(completeArchiveCards>=6,`Archive shows at least six complete cards at ${width}x${height}`);
  await capture(`archive-${width}x${height}`);
  await page.locator('.archive-menu').click();await visibleControls('.menu-body button');await page.locator('.dialog-header [data-action="close"]').click();
  await page.locator('#archive-panel').evaluate(n=>n.scrollTop=n.scrollHeight/2);
  await page.waitForFunction(()=>{const p=document.querySelector('#archive-panel'),r=p.getBoundingClientRect();return [...p.querySelectorAll('.quick-add:not(:disabled)')].some(n=>{const b=n.getBoundingClientRect();return b.left>r.left&&b.right<r.right&&b.top>r.top&&b.bottom<r.bottom;});});
  const target=await page.locator('#archive-panel').evaluate(p=>{const r=p.getBoundingClientRect();const add=[...p.querySelectorAll('.quick-add:not(:disabled)')].find(n=>{const b=n.getBoundingClientRect();return b.left>r.left&&b.right<r.right&&b.top>r.top&&b.bottom<r.bottom;});return {id:add.dataset.quickAdd,scroll:p.scrollTop};});
  await page.locator(`.archive-screen [data-quick-add="${target.id}"]`).click();
  assert.ok(Math.abs(await page.locator('#archive-panel').evaluate(n=>n.scrollTop)-target.scroll)<2,'Archive add retains scroll');
  await page.locator(`.archive-screen [data-quick-remove="${target.id}"]`).click();
  assert.ok(Math.abs(await page.locator('#archive-panel').evaluate(n=>n.scrollTop)-target.scroll)<2,'Archive remove retains scroll');
  await page.locator('[data-category="Spell"]').click();
  assert.equal(await page.locator('.card-tile:not([data-kind="spell"])').count(),0);
  await page.locator('[data-category="All"]').click();
  await page.route('**/images.ygoprodeck.com/images/{cards,cards_small}/*.jpg',async route=>route.fulfill({body:await readFile('assets/card-back.jpg'),contentType:'image/jpeg'}));
  await page.locator('#card-search').fill('Mystical Elf');await page.locator('.card-inspect').click();
  await visibleControls('.detail-body button,.detail-body select,.detail-body summary,.detail-body .card-battle-stats');
  assert.ok(await page.locator('.detail-top .card-art-frame').evaluate(n=>n.clientHeight/n.closest('.detail-body').clientHeight>.65),'Card art uses most of the reader height');
  assert.ok(await page.locator('.card-art-frame').evaluate(n=>{const stats=n.nextElementSibling;return !!stats?.classList.contains('card-battle-stats')&&n.parentElement.querySelectorAll('.card-battle-stats').length===1;}),'ATK and DEF sit below the art');
  assert.match(await page.locator('.card-publication').textContent(),/TCG.*\d{4}-\d{2}-\d{2}/);assert.match(await page.locator('.card-set-details').textContent(),/Layout test set/);
  await page.locator('.card-set-details summary').click();await visibleControls('.card-set-details ul');await capture(`archive-card-reader-${width}x${height}`);
  await page.locator('.effect-text').waitFor();await page.locator('.dialog-header [data-action="close"]').click();await page.locator('[data-action="clear-search"]').click();
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js'),{createDeck,addCard}=await import('/src/core.js');
   let deck=createDeck('Workshop check','layout-deck');for(const card of state.cards.filter(c=>/Monster|Spell Card|Trap Card/.test(c.type)&&!/Fusion|Synchro|Xyz|Link/.test(c.type)).slice(0,14))deck=addCard(deck,card);
   state.draft=deck;navigate('decks');
  });
  await page.locator('.builder-panels .card-tile').first().waitFor();
  await fittedShell();assert.equal(await page.locator('.topbar').isVisible(),false,'Builder removes the app header');
  await visibleControls('.deck-switch-row button,.deck-switch-row select,.builder-panel-heading button,.deck-tabs button,#deck-query,.builder-archive-panel .search-row button,#card-search');
  assert.ok(await page.locator('.builder-deck-panel .deck-tray').evaluate(e=>e.clientHeight>140),'Deck has room for card tiles');
  assert.ok(await page.locator('#archive-panel').evaluate(e=>e.clientHeight>180),'Archive uses the recovered header space');
  assert.ok(await page.locator('.builder-deck-panel .copy-count').first().evaluate(e=>e.getBoundingClientRect().width<30),'Quantity badges stay small');
  await checkQuantityTargets('.deck-screen .quick-controls button');
  for(const [panel,items] of [['.deck-tray','.tray-card'],['#archive-panel','.card-tile']]){
   const full=await page.locator(panel).evaluate((node,items)=>{const p=node.getBoundingClientRect();return [...node.querySelectorAll(items)].filter(c=>{const r=c.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right+1&&r.top>=p.top&&r.bottom<=p.bottom+1;}).length;},items);
   assert.ok(full>=3,`${panel} shows at least three complete cards at ${width}x${height}`);
  }
  assert.ok(await page.locator('.deck-inspect').first().evaluate(node=>{const art=node.querySelector('img,.image-fallback');return art.getBoundingClientRect().height/node.getBoundingClientRect().height>.75;}),'Most of each tile is card artwork');
  await capture(`builder-${width}x${height}`);
  await page.locator('[data-action="deck-options"]').click();assert.ok(await page.locator('#modal').evaluate(n=>n.clientWidth>=Math.min(480,Math.max(innerWidth,innerHeight)-24)-4),'Shared menus use the landscape width');await visibleControls('.menu-body button');await page.locator('[data-action="app-info"]').click();await visibleControls('.menu-body button');await page.locator('.dialog-header [data-action="close"]').click();
  const taxonomyFields=['attribute','race','subtype','mechanic','spellTrapType'];
  await page.locator('[data-action="filters"]').click();
  const taxonomy=await page.locator('#filters-form').evaluate((form,fields)=>Object.fromEntries(fields.map(key=>[key,[...form.querySelectorAll(`[name="${key}"]`)].map(o=>({value:o.value,label:o.closest('.radio-card').querySelector('.choice-label').textContent}))])),taxonomyFields);
  assert.ok(taxonomy.subtype.some(o=>o.value==='Effect'));assert.ok(taxonomy.attribute.some(o=>o.value==='DIVINE'));
  await choiceControls('#filters-form');await capture(`builder-filters-${width}x${height}`);
  await page.locator('[data-filter-panel="year"]').click();await choiceControls('#filters-form');await capture(`builder-year-filters-${width}x${height}`);await chooseRadio('#release-start-year','2006');await chooseRadio('#release-year','2006');await capture(`exact-year-filters-${width}x${height}`);await page.locator('#filters-form button[type="submit"]').click();
  assert.ok(await page.evaluate(async()=>{const {state}=await import('/src/app.js');return state.filtered.length>0&&state.filtered.every(c=>c.tcgDate?.startsWith('2006'));}));
  await page.locator('[data-action="filters"]').click();await page.locator('[data-filter-panel="year"]').click();assert.equal(await page.locator('#release-start-year input:checked').inputValue(),'2006');assert.equal(await page.locator('#release-year input:checked').inputValue(),'2006');await page.locator('[data-action="reset-filters"]').click();await page.locator('[data-action="filters"]').click();
  await chooseRadio('#filters-form [name="subtype"]','Effect');await page.locator('#filters-form button[type="submit"]').click();
  assert.ok(await page.locator('.builder-archive-panel .card-tile').count());
  assert.ok(await page.evaluate(async()=>{const {state}=await import('/src/app.js');const {isEffectMonster}=await import('/src/card-filters.js');return state.filtered.every(isEffectMonster);}));
  await page.locator('[data-action="filters"]').click();await page.locator('[data-action="reset-filters"]').click();
  await page.locator('[data-action="deck-options"]').click();await page.locator('[data-action="rules"]').click();
  await visibleControls('.rules-body .button-row button,.rules-body .dialog-actions button');
  for(const value of ['allow','block']){const radio=page.locator(`.rules-body [name="Synchro"][value="${value}"]`);await radio.locator('..').scrollIntoViewIfNeeded();await radio.check();}
  await page.locator('.rules-body .mechanic-list').evaluate(n=>n.scrollTop=0);await capture(`mechanic-rules-${width}x${height}`);await page.locator('.rules-body .dialog-actions [data-action="close"]').click();
  const query=page.locator('#card-search');await query.fill('Mystical Elf');
  await page.locator('.builder-archive-panel [data-quick-add]').first().click();
  assert.equal(await query.inputValue(),'Mystical Elf');assert.ok(await page.locator('.builder-deck-panel .tray-card').count());
  await page.evaluate(async()=>{const {navigate}=await import('/src/app.js');navigate('solo');});await visibleControls('.solo-setup button,.solo-setup select');
  for(const source of ['saved','set','cards']){
   await page.locator('#solo-source').selectOption(source);
   if(source==='set'){await page.waitForFunction(()=>document.querySelector('#solo-set')?.textContent.includes('Layout test set (2003)'));assert.equal(await page.locator('#solo-set option').filter({hasText:'Layout test set (2003)'}).getAttribute('value'),'Layout test set');await page.locator('#solo-set').selectOption('Layout test set');assert.equal(await page.locator('#solo-set').inputValue(),'Layout test set');assert.equal(await page.locator('.solo-set-year').textContent(),'2003');await visibleControls('.solo-set-year');await capture(`released-set-${width}x${height}`);}
   await visibleControls('.solo-setup button,.solo-setup select');
  }
  await page.locator('[data-duel-tab="1"]').click();
  for(const source of ['saved','set','cards']){
   await page.locator('#solo-source').selectOption(source);if(source==='saved'){assert.ok(await page.locator('#solo-size').isDisabled());await page.locator('#solo-resize').selectOption('resize');}await page.locator('#solo-size').selectOption('60');assert.equal(await page.locator('#solo-size').inputValue(),'60');await visibleControls('.solo-setup button,.solo-setup select');
   if(source==='set')await capture(`ai-deck-size-${width}x${height}`);
  }
  await page.locator('#solo-size').selectOption('30');await page.locator('[data-duel-tab="0"]').click();await page.locator('[data-duel-tab="1"]').click();assert.equal(await page.locator('#solo-size').inputValue(),'30');
  for(const tab of [1,2,3,0]){await page.locator(`[data-duel-tab="${tab}"]`).click();if(tab===2)await capture(`match-settings-${width}x${height}`);await visibleControls('.solo-setup button,.solo-setup select,.solo-setup input');}
  assert.match(await page.locator('.duel-era').textContent(),/2010 LAB/);
  await page.locator('[data-duel="filters"]').click();assert.equal(await page.locator('[name="cutoff"]:checked').inputValue(),'2010-12-31');
  const duelTaxonomy=await page.locator('#duel-filters').evaluate((form,fields)=>Object.fromEntries(fields.map(key=>[key,[...form.querySelectorAll(`[name="${key}"]`)].map(o=>({value:o.value,label:o.closest('.radio-card').querySelector('.choice-label').textContent}))])),taxonomyFields);assert.deepEqual(duelTaxonomy,taxonomy);
  await chooseRadio('#duel-filters [name="attribute"]','DIVINE');await chooseRadio('#duel-filters [name="subtype"]','Effect');await chooseRadio('#duel-filters [name="spellTrapType"]','Continuous');
  await choiceControls('#duel-filters');await capture(`duel-filters-${width}x${height}`);
  await page.locator('#duel-filters button[type="submit"]').click();assert.match(await page.locator('.solo-filter-summary').textContent(),/DIVINE/);
  await page.locator('[data-duel="filters"]').click();assert.equal(await page.locator('#duel-filters [name="attribute"]:checked').inputValue(),'DIVINE');
  for(const field of ['attribute','subtype','spellTrapType'])await chooseRadio(`#duel-filters [name="${field}"]`,'');
  await chooseRadio('[name="cutoff"]','2005-12-31');await choiceControls('#duel-filters');await page.locator('#duel-filters button[type="submit"]').click();
  assert.match(await page.locator('.solo-filter-summary').textContent(),/2005 & earlier/);
  await page.locator('[data-duel="filters"]').click();await chooseRadio('[name="cutoff"]','2006-12-31');await page.locator('#duel-filters button[type="submit"]').click();
  for(const year of [2007,2008,2009,2010]){
   await page.locator('[data-duel="filters"]').click();await chooseRadio('[name="cutoff"]',year+'-12-31');await choiceControls('#duel-filters');await page.locator('#duel-filters button[type="submit"]').click();assert.ok((await page.locator('.solo-filter-summary').textContent()).includes(year+' & earlier'));
  }
  await page.locator('[data-duel-tab="2"]').click();await page.locator('.solo-ai-badge[data-duel="learning"]').click();
  await visibleControls('.duel-learning-body button');await capture(`learning-settings-${width}x${height}`);
  await page.locator('[data-duel="learning-toggle"]').click();assert.match(await page.locator('.solo-ai-badge').textContent(),/Fixed/);
  await page.locator('[data-duel="learning-toggle"]').click();await page.locator('[data-duel="learning-reset-confirm"]').click();await visibleControls('.duel-learning-body button');await page.locator('[data-duel="learning-reset"]').click();
  await visibleControls('.duel-learning-body button');await page.locator('.duel-learning-body .primary[data-action="close"]').click();
  await capture(`setup-${width}x${height}`);
  if([844,390,568,320].includes(width)){
   // Mount the production controller at a genuine native Type/Attribute prompt.
   for(const card of ['DNA Surgery','DNA Transplant']){
    await page.evaluate(async card=>{
     const {navigate,state}=await import('/src/app.js');navigate('home');
     const e=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');
     const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=e.createNativeBackend();
     let match=await engine.createMatch([0,1].map(()=>({name:'Layout test',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:27,openingHands:[[],[]],initialFields:[{monsters:[{card:get('Mystical Elf')}],spells:[{card:get(card),faceUp:false}]},{}]});
     match=engine.applyAction(match,match.actions[0].find(a=>a.type==='ACTIVATE'),0);
     const main=document.querySelector('#main'),modal=document.querySelector('#modal');
     const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});
     controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
    },card);
    await page.locator('.duel-declaration-picker').waitFor();
    const count=await page.locator('.duel-declaration').count();assert.ok(count>=6);
    assert.equal(await page.locator('.duel-declaration svg').count(),count);
    await visibleControls('.duel-choice-footer button');
    const list=page.locator('#duel-options-list');
    if(card==='DNA Surgery')assert.ok(await list.evaluate(e=>e.scrollHeight>e.clientHeight),'Types must have a real scroll range');
    await page.locator('.duel-declaration').first().scrollIntoViewIfNeeded();await capture(`emblems-first-${card.replaceAll(' ','-')}-${width}x${height}`);await page.locator('.duel-declaration').last().scrollIntoViewIfNeeded();await page.locator('.duel-declaration').last().click();
    await page.locator('.duel-choice-footer button[data-choice-tone="teal"]:enabled').waitFor();
    await visibleControls('.duel-choice-footer button');await capture(`${card.replaceAll(' ','-')}-${width}x${height}`);
    await page.locator('.duel-choice-footer button[data-choice-tone="teal"]').click();await page.waitForFunction(()=>!window.layoutRig.getMatch().choice);
    await page.locator('[data-duel="duel-menu"]').click();await page.locator('.duel-menu-body').waitFor();
    assert.ok(await page.locator('.duel-menu-body .display-link').evaluate(button=>button.scrollWidth<=button.clientWidth+1),'Display label fits the pause menu');
    await capture(`pause-${width}x${height}`);await visibleControls('.duel-menu-body button,.duel-menu-body select');
    await page.locator('.duel-menu-body .primary[data-action="close"]').click();
    await page.evaluate(()=>window.layoutRig.destroy());
   }
  }
  // Required effects from the same event must wait for the player's order.
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Trigger order',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:27,openingHands:[[get('Dark Hole')],[]],initialFields:[{monsters:['Sangan','Witch of the Black Forest'].map(name=>({card:get(name)}))},{}]});match=engine.applyAction(match,match.actions[0].find(a=>a.type==='ACTIVATE'),0);
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-response-body').waitFor();assert.match(await page.locator('.duel-response-context').textContent(),/Choose the next required effect/);assert.equal(await page.locator('[data-duel="response-pass"],[data-duel="response-turn"]').count(),0);await capture(`required-order-before-${width}x${height}`);await visibleControls('.duel-response-body button');
  await page.locator('[data-response-index][aria-label^="Witch"]').click();await capture(`required-trigger-order-${width}x${height}`);await page.locator('[data-duel="response-activate"]').click();await page.waitForFunction(()=>window.layoutRig.getMatch().choice&&document.querySelector('.duel-arena')?.dataset.moving==='false');assert.deepEqual(await page.evaluate(()=>window.layoutRig.getMatch().chain.map(c=>c.card.name)),['Witch of the Black Forest','Sangan']);await page.evaluate(()=>window.layoutRig.destroy());
  // Win a real battle, inspect the MP2 timing note, then resolve the native
  // End Phase trigger, target and battle-position choice through production UI.
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');
   const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');
   const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Level-up check',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:17,first:1,openingHands:[[get('Armed Dragon LV7')],[]],initialFields:[{monsters:[{card:get('Armed Dragon LV5')}]},{monsters:[{card:get('Mystical Elf')}]}]});
   const apply=(type,side=match.active)=>{const action=match.actions[side].find(a=>a.type===type);if(!action)throw Error('Missing level-up setup command '+type);match=engine.applyAction(match,action,side);};
   apply('END',1);apply('NEXT',0);apply('ATTACK',0);
   match=engine.applyAction(match,match.actions[0].find(a=>a.target===match.players[1].monsters.find(Boolean).uid),0);match=engine.applyAction(match,match.actions[0].find(a=>a.finish),0);
   for(let n=0;n<120&&(match.choice||match.window||match.pending);n++){const side=match.actions[0].length?0:1;match=engine.applyAction(match,match.actions[side].find(a=>a.type==='PASS')||engine.chooseAIAction(match,side),side);}
   apply('NEXT',0);if(match.phase!=='main2')throw Error('Expected Main Phase 2 after battle');
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');
   const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});
   controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-arena[data-moving="false"]').waitFor();
  const levelSource=await page.evaluate(()=>window.layoutRig.getMatch().players[0].monsters.find(c=>c?.card.name==='Armed Dragon LV5').uid);
  await page.locator(`[data-duel-card="${levelSource}"]`).click();await page.locator('.duel-summon-note').waitFor();
  assert.match(await page.locator('.duel-summon-note').textContent(),/End Phase effect/);await visibleControls('.duel-card-viewer button');await capture(`level-up-timing-${width}x${height}`);
  await page.locator('.duel-card-viewer .read-close').click();assert.equal(await page.locator('[data-duel="end"]').textContent(),'End Phase');await page.locator('[data-duel="end"]').click();
  await page.locator('.duel-response-body').waitFor();assert.match(await page.locator('.duel-response-description').textContent(),/^During the End Phase/);await visibleControls('.duel-response-body button');await capture(`level-up-trigger-${width}x${height}`);
  await page.locator('[data-duel="response-activate"]').click();await page.locator('.duel-choice-card').filter({hasText:'Armed Dragon LV7'}).click();
  await page.locator('.duel-arena[data-moving="false"]').waitFor();await page.locator('.duel-choice-footer [data-choice-tone="teal"]:enabled').click();
  await page.locator('.duel-choice-action').filter({hasText:'Attack Position'}).waitFor();await page.locator('.duel-arena[data-moving="false"]').waitFor();await page.locator('.duel-choice-action').filter({hasText:'Attack Position'}).click();
  await page.waitForFunction(()=>window.layoutRig.getMatch().players[0].monsters.some(c=>c?.card.name==='Armed Dragon LV7')&&document.querySelector('.duel-arena')?.dataset.moving==='false');
  await page.evaluate(()=>window.layoutRig.destroy());
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');
   const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend();
   const match=await engine.createMatch([0,1].map(()=>({name:'Effect review',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:17,openingHands:[[get('Armed Dragon LV7')],[]],initialFields:[{monsters:[{card:get('Armed Dragon LV5')}]},{monsters:[{card:get('Mystical Elf')}]}]});
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-arena[data-moving="false"]').waitFor();const reviewSource=await page.evaluate(()=>window.layoutRig.getMatch().players[0].monsters[0].uid);await page.locator(`[data-duel-card="${reviewSource}"]`).click();await page.locator('[data-duel-group]').filter({hasText:'Activate · Destroy'}).click();
  await visibleControls('.duel-activation-review button');assert.match(await page.locator('[aria-label="Effect to activate"]').textContent(),/send 1 monster from your hand/);await capture(`activation-review-${width}x${height}`);
  await page.locator('[data-duel="confirm-activation"]').click();await page.locator('.duel-arena[data-moving="false"]').waitFor();await page.locator('.duel-choice-footer [data-duel="cancel-activation"]').click();await page.waitForFunction(()=>!window.layoutRig.getMatch().choice&&document.querySelector('.duel-arena')?.dataset.moving==='false');
  assert.ok(await page.evaluate(()=>window.layoutRig.getMatch().players[0].hand.some(c=>c.card.name==='Armed Dragon LV7')));await page.evaluate(()=>window.layoutRig.destroy());
  await page.route('**/images.ygoprodeck.com/images/cards_small/*.jpg',async route=>route.fulfill({body:await readFile('assets/card-back.jpg'),contentType:'image/jpeg'}));
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Cyber Jar reveal',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:17,openingHands:[[],[]],initialFields:[{monsters:[{card:get('Cyber Jar'),faceUp:false,defense:true}]},{}]});match=engine.applyAction(match,match.actions[0].find(a=>a.type==='POSITION'),0);
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-reveal-list').waitFor();assert.equal(await page.locator('[data-duel-reveal-card]').count(),5);await visibleControls('.duel-reveal-body button');await capture(`cyber-jar-reveal-${width}x${height}`);
  await page.locator('[data-duel="reveal-done"]').click();await page.locator('.duel-position-card').waitFor();assert.match(await page.locator('.duel-position-card').textContent(),/Mystical Elf/);await visibleControls('.duel-picker-body button,.duel-position-card>img,.duel-position-card strong,.duel-position-card small');await capture(`cyber-jar-position-${width}x${height}`);
  await page.locator('[data-duel="read-position-card"]').click();await visibleControls('.duel-selection-info button');await page.locator('[data-duel="selection-back"]').click();assert.match(await page.locator('.duel-position-card').textContent(),/Mystical Elf/);await page.locator('.dialog-header [data-action="close"]').click();await page.evaluate(()=>window.layoutRig.destroy());
  // A real Alien flip verifies the new live counter badge and inspector on
  // the same eight small/rotated screens as the rest of the arena.
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');
   const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');
   const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Counter layout',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:67,openingHands:[[],[]],initialFields:[{monsters:[{card:get('Alien Grey'),faceUp:false,defense:true}]},{monsters:[{card:get('Blue-Eyes White Dragon')}]}]});
   match=engine.applyAction(match,match.actions[0].find(a=>a.type==='POSITION'),0);
   for(let n=0;n<120&&(match.choice||match.window||match.reveals?.length);n++){const side=match.actions[0].length?0:1;match=engine.applyAction(match,match.actions[side].find(a=>a.type==='PASS')||engine.chooseAIAction(match,side),side);}
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');
   const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});
   controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-counter-badge').waitFor();await page.locator('.duel-arena[data-moving="false"]').waitFor();assert.equal(await page.locator('.duel-counter-badge').getAttribute('title'),'1 A-Counter');
  await visibleControls('.duel-counter-badge,.duel-controls button');await capture(`alien-counter-${width}x${height}`);
  await page.locator('.duel-zone:has(.duel-counter-badge)').click();assert.equal(await page.locator('.duel-counter-description').textContent(),'1 A-Counter');await visibleControls('.duel-card-viewer button');assert.ok(await page.locator('.duel-inspect-visual .card-battle-stats').count());await capture(`counter-inspection-${width}x${height}`);
  const releasePanel=page.locator('.duel-card-viewer .reader-print');
  await releasePanel.locator(':scope > summary').click();
  await releasePanel.locator('.card-publication').scrollIntoViewIfNeeded();
  await visibleControls('.duel-card-viewer .card-publication');
  assert.match(await releasePanel.locator('.card-release-date').innerText(),/TCG.*\d{4}-\d{2}-\d{2}/s);
  await visibleControls('.duel-card-viewer .read-top button,.duel-card-viewer .read-footer button');
  await page.locator('.duel-card-viewer .read-close').click();await page.evaluate(()=>window.layoutRig.destroy());
  // A real Big Eye prompt: five visible rows, stable reads, actual native order.
  await page.evaluate(async()=>{
   const {navigate,state}=await import('/src/app.js');navigate('home');
   const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');
   const catalog=state.cards,get=name=>catalog.find(c=>c.name===name),engine=createNativeBackend(),names=['Mystical Elf','Summoned Skull','Dark Magician','Blue-Eyes White Dragon','Man-Eater Bug','Big Eye'];
   let match=await engine.createMatch([0,1].map(()=>({name:'Order check',main:Array.from({length:40},(_,i)=>get(names[i%names.length])),extra:[]})),{cards:catalog,seed:17,openingHands:[[],[]],initialFields:[{monsters:[{card:get('Big Eye'),defense:true,faceUp:false}]},{}]});
   match=engine.applyAction(match,match.actions[0].find(a=>a.type==='FLIP'||a.type==='POSITION'),0);
   for(let n=0;n<30&&match.choice?.selectionType!=='sort_card';n++){const side=match.actions[0].length?0:1;match=engine.applyAction(match,match.actions[side].find(a=>a.number===5)||match.actions[side].find(a=>a.type==='PASS')||engine.chooseAIAction(match,side),side);}
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');let launches=0;
   const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async(...args)=>launches++?engine.createMatch(...args):match}});
   controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-order-picker').waitFor();await visibleControls('.duel-order-picker button');
  assert.equal(await page.locator('[data-order-index]').count(),5);
  await page.locator('[data-order-index]').last().locator('[data-order-direction="-1"]').click();
  const order=await page.locator('[data-order-index]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.orderIndex)));
  for(const selector of ['[data-duel="read-choice-source"]','[data-order-read]']){
   await page.locator(selector).first().click();await visibleControls('.duel-selection-info button');
   assert.ok(await page.locator('.selection-info-copy .effect-text').evaluate(e=>e.clientHeight>40));
   await page.route('**/images.ygoprodeck.com/images/cards/*.jpg',async route=>route.fulfill({body:await readFile('assets/card-back.jpg'),contentType:'image/jpeg'}));
   // Reopen after installing the full-art response so decode actually runs.
   await page.locator('[data-duel="selection-back"]').click();await page.locator(selector).first().click();
   await page.waitForFunction(()=>document.querySelector('.selection-info-art img.duel-inspect-full')?.complete);
   assert.equal(await page.locator('.selection-info-art img').count(),1,'Decoded art replaces the thumbnail');
   assert.ok(await page.locator('.duel-selection-info').evaluate(panel=>{const art=panel.querySelector('.selection-info-art').getBoundingClientRect(),copy=panel.querySelector('.selection-info-copy').getBoundingClientRect();return innerWidth>innerHeight?art.right<=copy.left+1:art.bottom<=copy.top+1;}),'Art and effect text occupy separate columns even on a rotated phone');
   assert.ok(await page.locator('.duel-selection-info .card-battle-stats').count());assert.ok(await page.locator('.duel-selection-info .card-publication').count());
   if(selector.includes('source'))await capture(`effect-reader-${width}x${height}`);
   await page.locator('[data-duel="selection-back"]').click();
   assert.deepEqual(await page.locator('[data-order-index]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.orderIndex))),order);
  }
  await visibleControls('.duel-order-picker button');await capture(`reorder-${width}x${height}`);
  const expected=await page.evaluate(order=>order.map(i=>window.layoutRig.getMatch().choice.ordering.cards.find(c=>c.index===i).card.id),order);
  await page.locator('[data-duel="order-confirm"]').click();await page.waitForFunction(()=>!window.layoutRig.getMatch().choice);
  assert.deepEqual(await page.evaluate(()=>window.layoutRig.getMatch().players[0].deck.slice(-5).reverse().map(c=>c.card.id)),expected);
  await page.locator('[data-duel="duel-menu"]').click();await page.locator('[data-duel="surrender"]').click();await page.locator('[data-duel="confirm-surrender"]').click();
  await page.locator('.duel-arena[data-moving="false"] [data-duel="rematch"]').click();
  await page.waitForFunction(()=>window.layoutRig.getMatch()?.winner===null&&document.querySelector('.duel-arena')?.dataset.moving==='false');
  assert.equal(await page.locator('.solo-setup').count(),0);assert.equal(await page.locator('.duel-hand-card').count(),5);
  // Random opening hands can legally offer Scapegoat during Draw/Standby.
  // Resolve that real response before the final, presentation-only hand fixture.
  await page.waitForFunction(()=>{const s=window.layoutRig.getMatch();return s.phase==='main1'&&!s.choice&&!s.window&&document.querySelector('.duel-arena')?.dataset.moving==='false'||document.querySelector('#modal').open&&document.querySelector('.duel-response-body');});
  if(await page.locator('.duel-response-body').isVisible()){
   await page.locator('[data-duel="response-turn"]').click();
   await page.waitForFunction(()=>{const s=window.layoutRig.getMatch();return s.phase==='main1'&&!s.choice&&!s.window&&document.querySelector('.duel-arena')?.dataset.moving==='false';});
  }
  for(const count of [5,6,12,20]){
   // This final layout fixture needs no further core actions: expose ten real
   // card instances to the renderer, then destroy the native match afterward.
   if(count>5)await page.evaluate(count=>{const player=window.layoutRig.getMatch().players[0];player.hand.push(...player.deck.splice(player.hand.length-count));window.layoutRig.refresh();},count);
   for(const inset of [4,21]){
   await page.evaluate(inset=>{document.documentElement.style.setProperty('--duel-safe-bottom',`${inset}px`);window.layoutRig.refresh();},inset);
   await visibleControls('.duel-hand-rack,.duel-hand-zoom,.duel-controls button');
   assert.ok(await page.locator('.duel-hand-rack').evaluate(rack=>{
     const card=rack.querySelector('.duel-hand-card'),last=rack.querySelector('.duel-hand-shell:last-child button');
     rack.scrollLeft=rack.scrollWidth;
     const r=last.getBoundingClientRect(),reachable=last.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
     rack.scrollLeft=0;
     return reachable&&Math.min(card.offsetWidth,card.offsetHeight)>=44;
   }),'Last hand card is reachable with a 44px minimum target');
   const collisions=await page.locator('.duel-hand-rack').evaluateAll(cards=>{
    const controls=[...document.querySelectorAll('.duel-controls button,.player-life,.duel-hand-zoom')].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect());
    return cards.flatMap(n=>{const r=n.getBoundingClientRect();return controls.some(c=>Math.min(r.right,c.right)-Math.max(r.left,c.left)>1&&Math.min(r.bottom,c.bottom)-Math.max(r.top,c.top)>1)?[n.getAttribute('aria-label')]:[];});
   });
   assert.deepEqual(collisions,[],'The lowered/right-shifted hand stays clear of LP, zoom and phase actions');
   await capture(`player-hand-${count}-${inset}-${width}x${height}`);
   await page.locator('[data-duel="hand-zoom"]').click();await visibleControls('.duel-hand-rack,.duel-hand-zoom,.duel-controls button');
   await page.locator('[data-duel="hand-zoom"]').click();
   }
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('--duel-safe-bottom'));
  await page.evaluate(()=>window.layoutRig.destroy());
  // Real core chain response, followed by presentation-only geometry fixtures.
  await page.evaluate(()=>localStorage.setItem('duel-atlas.response.v1','auto'));
  await page.evaluate(async()=>{
   const {state,navigate}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js');const catalog=state.cards,get=n=>catalog.find(c=>c.name===n),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Chain feedback',main:Array(40).fill(get('Mystical Elf')),extra:[]})),{cards:catalog,seed:93,first:0,openingHands:[[get('Dian Keto the Cure Master'),get('Chain Strike')],[]]});
   match=engine.applyAction(match,match.actions[0].find(a=>a.type==='ACTIVATE'&&engine.findCard(match,a.uid)?.card.name==='Dian Keto the Cure Master'),0);
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:title=>`<div class="dialog-header"><h2>${title}</h2><button data-action="close">×</button></div>`,toast:message=>{throw Error(message);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  const readyCard=page.locator('.duel-hand-card[data-can-respond]');
  await readyCard.waitFor();
  assert.equal(await page.locator('#modal[open]').count(),0,'No response dialog by default');
  await capture(`field-response-${width}x${height}`);
  await page.locator('[data-duel=response-mode]').click();
  await visibleControls('.response-settings button');
  await page.locator('[data-response-mode=field]').click();
  await readyCard.waitFor();
  assert.equal(await page.locator('[data-duel=response-mode]').textContent(),'Field');
  await page.locator('[data-duel=respond]').click();
  await page.locator('.duel-response-chain').waitFor();await visibleControls('.duel-response-body button');assert.match(await page.locator('[data-duel="response-activate"]').textContent(),/Link 2/);await capture(`chain-response-${width}x${height}`);
  await page.locator('.duel-response-body .dialog-header [data-action="close"]').click();await visibleControls('.duel-chain-rack button');await page.locator('.duel-chain-rack button').first().click();await page.locator('.duel-selection-info').waitFor();assert.match(await page.locator('.duel-selection-info h2').textContent(),/Dian Keto/);await page.locator('[data-duel="selection-back"]').click();await visibleControls('.duel-chain-body button');await page.locator('[data-duel="chain-back"]').click();await page.locator('[data-duel="respond"]').click();await page.locator('.duel-response-chain').click();await visibleControls('.duel-chain-body button');assert.equal(await page.locator('.duel-chain-list li').count(),1);await page.locator('[data-duel="chain-back"]').click();
  await page.locator('[data-duel="response-activate"]').click();await page.waitForFunction(()=>window.layoutRig.getMatch().players[1].lp===7200&&document.querySelector('.duel-arena').dataset.moving==='false');
  assert.equal(await page.locator('.duel-feedback-host').textContent(),'−800+1,000');await capture(`chain-receipt-${width}x${height}`);
  await visibleControls('.duel-chain-open');await page.locator('.duel-chain-open').click();await visibleControls('.duel-chain-body button');assert.equal(await page.locator('.duel-chain-list li').count(),2);await capture(`chain-history-${width}x${height}`);await page.locator('[data-duel="chain-back"]').click();assert.equal(await page.locator('#modal').evaluate(m=>m.open),false);
  // Cancel the production receipt before the standalone animation fixtures.
  await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
  for(const kind of ['damage','gain','chain']){
   await page.evaluate(async kind=>{
    window.feedbackRig?.cancel();const {createFeedbackPlayer}=await import('/src/duel/feedback.js');window.feedbackRig=createFeedbackPlayer({getRoot:()=>document.querySelector('.duel-feedback-host'),getArena:()=>document.querySelector('#main')});
    const {state}=await import('/src/app.js');const event=kind==='chain'?{type:'chain',stage:'add',link:4,total:4,side:0,card:state.cards.find(c=>c.name==='Accumulated Fortune')}:{type:'life',side:kind==='gain'?1:0,before:8000,after:kind==='gain'?9000:6800,delta:kind==='gain'?1000:-1200,amount:kind==='gain'?1000:1200,kind,source:kind==='gain'?'Chain Healing':'Chain Strike',chainLink:2};window.feedbackWork=window.feedbackRig.play([event]);
   },kind);
   assert.equal(await page.locator('#modal').evaluate(m=>m.open),false,'Feedback is unobscured by a dialog');await page.locator('[data-feedback]').waitFor();await page.locator('[data-feedback]').evaluate(p=>p.getAnimations().forEach(a=>{a.pause();a.currentTime=a.effect.getTiming().duration*.45;}));
   const geometry=await page.locator('[data-feedback]').evaluate(async p=>{const {localRect}=await import('/src/duel/viewport.js'),host=p.parentElement,r=localRect(p,host);return {x:r.left+r.width/2,y:r.top+r.height/2,w:host.clientWidth,h:host.clientHeight,contentFits:[p,...p.querySelectorAll('svg>g')].every(n=>{const b=localRect(n,host);return b.left>=0&&b.top>=0&&b.left+b.width<=host.clientWidth&&b.top+b.height<=host.clientHeight;})};});
   assert.ok(Math.abs(geometry.x-geometry.w/2)<2&&Math.abs(geometry.y-geometry.h/2)<2,JSON.stringify(geometry));assert.ok(geometry.contentFits,JSON.stringify(geometry));await capture(`feedback-${kind}-${width}x${height}`);
   if(kind!=='chain'){
    // Sample actual browser interpolation around the former braking waypoint.
    const motion=await page.locator('[data-feedback="life"]').evaluate(async p=>{
     const {localRect}=await import('/src/duel/viewport.js'),host=p.parentElement,animation=p.getAnimations()[0];
     const center=node=>{const r=localRect(node,host);return {x:r.left+r.width/2,y:r.top+r.height/2};};
     const origin={x:host.clientWidth/2,y:host.clientHeight/2},target=center(document.querySelector(`[data-field-lp="${p.dataset.side}"]`));
     const samples=[180,500,999,1100,1200,1300,1320,1340,1360,1400,1500,1600,1699].map(ms=>{animation.currentTime=ms;return {ms,...center(p)};});
     animation.currentTime=1350;return {origin,target,samples,duration:animation.effect.getTiming().duration};
    });
    assert.equal(motion.duration,1700);const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),total=distance(motion.origin,motion.target);
    assert.ok(motion.samples.filter(p=>p.ms<1000).every(p=>distance(p,motion.origin)<1),'LP amount holds in the centre for exactly one second');
    const travel=motion.samples.filter(p=>p.ms>=1000);assert.ok(distance(travel[0],motion.origin)>total*.01,'LP amount starts travelling immediately after the hold');
    assert.ok(travel.every((p,i)=>!i||distance(p,motion.target)<distance(travel[i-1],motion.target)),'LP amount keeps approaching its recipient');
    for(const ms of [1320,1340,1360]){const i=travel.findIndex(p=>p.ms===ms);assert.ok(distance(travel[i],travel[i-1])>total*.01,'No braking pause at the old midpoint');}
    assert.ok(distance(travel.at(-1),motion.target)<1,'LP amount arrives at the correct total');
    await capture(`feedback-${kind}-travel-${width}x${height}`);
   }

  }
  await page.evaluate(()=>window.feedbackWork);await visibleControls('.duel-chain-rack button');await capture(`chain-docked-${width}x${height}`);
  await page.evaluate(()=>{const {card}=window.layoutRig.getMatch().lastChain.links[0];window.feedbackWork=window.feedbackRig.play([{type:'chain',stage:'resolved',link:4,card,side:0}],{chain:[{chainLink:4,card}]});});
  await page.locator('.duel-chain-break').waitFor();await page.locator('.duel-chain-break').evaluate(p=>p.querySelectorAll('g').forEach(g=>g.getAnimations().forEach(a=>{a.pause();a.currentTime=a.effect.getTiming().duration*.5;})));await capture(`chain-breaking-${width}x${height}`);
  await page.evaluate(()=>{window.feedbackRig.cancel();document.querySelector('.duel-arena').dataset.moving='true';window.feedbackWork=window.feedbackRig.play([1,2,3,4].map(link=>({type:'chain',stage:'add',link,side:link%2,card:window.layoutRig.getMatch().lastChain.links[0].card})),{enabled:false});});
  await visibleControls('.duel-chain-rack button');
  const linkCollisions=await page.locator('.duel-chain-rack button').evaluateAll(links=>{const obstacles=[...document.querySelectorAll('.duel-controls button,.duel-utility-actions button,.duel-phase-rail li,.duel-card-visual')].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect());return links.filter(n=>{const r=n.getBoundingClientRect();return obstacles.some(b=>Math.min(r.right,b.right)-Math.max(r.left,b.left)>1&&Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>1);}).map(n=>n.getAttribute('aria-label'));});assert.deepEqual(linkCollisions,[],'Four links stay clear of phase/card/duel controls');await capture(`chain-four-link-rail-${width}x${height}`);
  await page.evaluate(()=>{window.feedbackRig.cancel();window.layoutRig.destroy();});
  // Native Morphing Jar #2: review both public excavations and actual results.
  await page.evaluate(async()=>{
   const {state,navigate}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js'),catalog=state.cards,get=n=>catalog.find(c=>c.name===n),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Jar excavation',main:['Dark Hole','Pot of Greed','Dark Magician','Mystical Elf','Dark Hole','Pot of Greed'].map(get),extra:[]})),{cards:catalog,seed:3,first:0,openingHands:[[],[]],initialFields:[{monsters:[{card:get('Morphing Jar #2'),faceUp:false,defense:true},{card:get('Mystical Elf')}]},{monsters:[{card:get('Mystical Elf')}]}]});match=engine.applyAction(match,match.actions[0].find(a=>a.type==='POSITION'&&a.flip),0);
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>modal.close(),dialogHeader:t=>`<div class="dialog-header"><h2>${t}</h2><button data-action="close">×</button></div>`,toast:e=>{throw Error(e);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.locator('.duel-reveal-body').waitFor();assert.match(await page.locator('.duel-reveal-caption').textContent(),/Your excavation/);await visibleControls('.duel-reveal-footer button');assert.equal(await page.locator('.duel-excavation-strip .duel-reveal-thumb img').count(),6);assert.ok(await page.locator('.duel-excavation-strip button').first().evaluate(button=>{const tray=button.closest('ol');return button.offsetHeight<=tray.clientHeight+1;}),'Excavation images and labels fit above Continue');await capture(`jar-your-excavation-${width}x${height}`);
  await page.locator('[data-duel="reveal-done"]').click();await page.waitForFunction(()=>document.querySelector('.duel-reveal-caption')?.textContent.includes('AI'));await capture(`jar-ai-excavation-${width}x${height}`);await page.locator('[data-duel="reveal-done"]').click();await page.waitForFunction(()=>!window.layoutRig.getMatch().reveals.length&&document.querySelector('.duel-arena').dataset.moving==='false');
  await page.locator('[data-duel="excavation"]').click();await visibleControls('.excavation-tabs button,.duel-excavation-body>.dialog-actions button');assert.match(await page.locator('.excavation-tabs').textContent(),/left in Deck/);assert.ok(await page.locator('.excavation-card-art').first().evaluate(n=>n.clientHeight>=80&&n.clientWidth>=50),'Excavation thumbnails remain readable on short phones');assert.ok(await page.locator('[data-excavation-read]').first().evaluate(button=>button.offsetHeight<=button.closest('ol').clientHeight+1),'The report shows each card and its result above the footer');await capture(`jar-results-${width}x${height}`);
  await page.locator('[data-excavation-side="1"]').click();await page.locator('[data-excavation-read]').last().scrollIntoViewIfNeeded();await page.locator('[data-excavation-read]').last().click();await page.locator('.duel-selection-info').waitFor();await visibleControls('.duel-selection-info button');await page.locator('[data-duel="selection-back"]').click();assert.equal(await page.locator('[data-excavation-side="1"]').getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>window.layoutRig.destroy());
  // Resolve a genuine Synchro material prompt through the field controls.
  await page.evaluate(async()=>{
   const {state,navigate}=await import('/src/app.js');navigate('home');const {createNativeBackend}=await import('/src/duel/native-engine.js'),{createSoloController}=await import('/src/duel/ui.js'),catalog=state.cards,get=n=>catalog.find(c=>c.name===n),engine=createNativeBackend();
   let match=await engine.createMatch([0,1].map(()=>({name:'Synchro layout',main:Array(40).fill(get('Mystical Elf')),extra:[get('Stardust Dragon')]})),{cards:catalog,seed:131,openingHands:[[],[]],initialFields:[{monsters:['Flamvell Magician','Mystical Elf','Mystical Elf'].map(n=>({card:get(n)}))},{}]});match=engine.applyAction(match,match.actions[0].find(a=>a.special&&a.type==='SUMMON'),0);
   const main=document.querySelector('#main'),modal=document.querySelector('#modal');const controller=createSoloController({main,modal,dbFactory:null,getCards:()=>catalog,getDecks:()=>[],getStatus:()=>'ready',showDialog:(html,classes)=>{modal.innerHTML=`<div class="dialog-body ${classes}">${html}</div>`;if(!modal.open)modal.showModal();},closeDialog:()=>{if(modal.open)modal.close();},dialogHeader:t=>`<div class="dialog-header"><h2>${t}</h2><button data-action="close">×</button></div>`,toast:e=>{throw Error(e);},onDesign(){},engine:{...engine,createMatch:async()=>match}});controller.enter();main.querySelector('[data-duel="start"]').click();window.layoutRig=controller;
  });
  await page.waitForFunction(()=>document.querySelector('.duel-arena')?.dataset.moving==='false');
  for(let step=0;step<6&&await page.evaluate(()=>!!window.layoutRig.getMatch().choice);step++){
   await visibleControls('.duel-controls button');await capture(`synchro-materials-${step}-${width}x${height}`);
   const confirm=page.locator('[data-duel="confirm-choice"]:not([disabled])');
   if(await confirm.count())await confirm.click();else if(await page.locator('.duel-zone[data-role="eligible"]').count())await page.locator('.duel-zone[data-role="eligible"]').first().click();else await page.locator('[data-duel-choice]').first().click();
   await page.waitForFunction(()=>document.querySelector('.duel-arena').dataset.moving==='false');
  }
  assert.equal(await page.evaluate(()=>window.layoutRig.getMatch().players[0].monsters.filter(Boolean).map(c=>c.card.name).sort().join()),'Mystical Elf,Stardust Dragon');
  await page.evaluate(()=>window.layoutRig.destroy());
  await context.close();page=null;
  console.log(`Menu controls fit ${width} × ${height}`);
 }
} catch(error){if(page)await page.screenshot({path:`${output}/failure.png`}).catch(()=>{});throw error;}
finally{await browser?.close();server.kill();}
