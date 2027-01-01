// Exercise the built PWA with real Cache Storage, IndexedDB, WebAssembly and
// a second, empty browser profile. No API fixture or pre-filled archive.
import {chromium,webkit} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const server=spawn(process.execPath,['scripts/serve.mjs','dist'],{env:{...process.env,PORT:'4195'}});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',reject);});
let browser;
const origin='http://127.0.0.1:4195/';
const errors=[];
async function profile(){
  const context=await browser.newContext({viewport:{width:1024,height:720},reducedMotion:'reduce'});
  // Fix only the fixture deal. Save UUIDs still come from the browser.
  await context.addInitScript(()=>{
    const random=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?a.fill(42):random(a);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin,{waitUntil:'load'});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
  await page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    localStorage.setItem('duel-atlas.solo-config.v1',JSON.stringify({first:'you',animations:false,sides:[0,1].map(()=>({subtype:'Normal',spells:false,traps:false}))}));
  });
  await context.setOffline(true);
  await page.reload();
  await page.locator('.bottom-nav [data-route=solo]').click();
  await page.locator('[data-duel=start]:enabled').waitFor();
  assert.ok(await page.evaluate(()=>navigator.serviceWorker.controller!==null));
  return page;
}
async function board(page){
  await page.locator('.duel-arena[data-moving=false]').waitFor();
  return page.locator('.duel-table').evaluate(root=>[...root.querySelectorAll('.duel-hand-card,.duel-zone.occupied,.duel-life,.atlas-turn')].map(n=>(n.getAttribute('aria-label')||n.innerText).replace(/ · Summoning$/,'')));
}
try{
  browser=await (process.env.BROWSER==='webkit'?webkit:chromium).launch({executablePath:process.env.CHROMIUM_PATH});
  const page=await profile();
  // Exercise the built shell and preferences while fully disconnected.
  await page.setViewportSize({width:1600,height:950});
  await page.locator('#display-shortcut').click();
  await page.selectOption('#display-mode','desktop');
  await page.selectOption('#display-limit','720');
  await page.selectOption('#display-text','large');
  await page.check('#display-reduced');
  assert.equal(await page.locator('#display-size').textContent(),'Desktop · 1280 × 720');
  await page.reload();
  await page.locator('html[data-display=desktop][data-text=large][data-motion=reduced]').waitFor();
  const shell=await page.locator('.app-shell').boundingBox();
  assert.equal(shell.width,1280);assert.equal(shell.height,720);
  await page.locator('.bottom-nav [data-route=solo]').click();
  await page.locator('[data-duel=start]:enabled').waitFor();
  await page.locator('[data-duel=start]').click();
  await board(page);
  const available=page.locator('.duel-hand-card.actionable');
  assert.ok(await available.count());
  const hand=page.locator('.duel-hand-card');
  await hand.first().click();
  const panel=page.locator('#modal[open]:has(.duel-card-viewer)');
  await panel.waitFor();
  assert.equal(await panel.evaluate(el=>el.matches(':modal')),false);
  const pane=await panel.boundingBox(),field=await page.locator('.duel-table').boundingBox();
  assert.ok(pane.x+pane.width<=field.x+1,'Desktop reserves a reader column');
  const selected=()=>page.locator('.duel-hand-card[data-reading]').getAttribute('data-duel-card');
  const initial=await selected();
  await page.keyboard.press('ArrowRight');assert.notEqual(await selected(),initial);
  await hand.first().click();assert.equal(await selected(),initial);
  await panel.locator('[data-art-toggle]').click();
  assert.equal(await panel.locator('[data-art-toggle]').getAttribute('aria-expanded'),'true');
  await page.locator('[data-duel=next]').click();
  await panel.waitFor({state:'hidden'});
  assert.match(await page.locator('.duel-phases [aria-current]').textContent(),/Main 1/);
  await page.setViewportSize({width:800,height:1050});
  await page.locator('[data-duel=duel-menu]').click();
  assert.equal(await page.locator('html').getAttribute('data-duel-rotated'),'false');
  await page.locator('[data-action=display-duel]').click();
  await page.locator('#display-reset').click();
  await page.locator('[data-action=duel-settings]').click();
  await page.locator('.duel-menu-body .primary[data-action=close]').click();
  await page.setViewportSize({width:390,height:844});
  await hand.first().click();
  const rotated=await panel.boundingBox();
  assert.ok(rotated.height<844*.46&&rotated.width<=390);
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  await page.setViewportSize({width:1024,height:720});
  await available.first().click();
  await page.locator('[data-duel-group]').filter({hasText:'Normal Summon'}).first().click();
  await page.locator('.yours .duel-zone.occupied').first().waitFor();
  const before=await board(page);
  await page.locator('[data-duel=duel-menu]').click();
  await page.locator('[data-duel=save-exit]').click();
  await page.locator('.home').waitFor();
  await page.reload();
  await page.locator('.bottom-nav [data-route=solo]').click();
  await page.locator('[data-duel-tab="3"]').click();
  await page.locator('[data-resume-duel]:enabled').waitFor();
  const downloaded=page.waitForEvent('download');
  await page.locator('[data-duel=export-duel-recovery]').click();
  const buffer=await readFile(await (await downloaded).path());
  await page.locator('[data-resume-duel]').first().click();
  assert.deepEqual(await board(page),before);
  const other=await profile();
  await other.locator('[data-duel-tab="3"]').click();
  const upload=()=>other.locator('#duel-backup').setInputFiles({name:'backup.json',mimeType:'application/json',buffer});
  await upload();
  await other.locator('#restore-backup').click();
  await other.locator('[data-resume-duel]').first().waitFor();
  await upload();
  await other.locator('#restore-backup').click();
  await other.locator('[data-resume-duel]').nth(1).waitFor();
  const ids=await other.locator('[data-resume-duel]').evaluateAll(nodes=>nodes.map(n=>n.dataset.resumeDuel));
  assert.equal(new Set(ids).size,2);
  await other.locator('[data-resume-duel]').first().click();
  assert.deepEqual(await board(other),before);
  const checks=await other.evaluate(async()=>{
    const {openDuelStore}=await import('/src/duel/duel-store.js');
    const a=await openDuelStore(localStorage),b=await openDuelStore(localStorage);
    const entry=a.saved.saves[0];
    await a.save({...entry,savedAt:entry.savedAt+1},entry.savedAt);
    const conflict=await b.save(entry,entry.savedAt).then(()=>false,e=>/Another tab/.test(e.message));
    const pending=b.checkpoint({...entry,id:'pending'});
    await Promise.all([pending,b.discard('pending')]);
    const discarded=!b.interrupted.entries.some(e=>e.id==='pending');
    const rollback=await b.import([{entry:{...entry,id:'new'}},{entry}]).then(()=>false,()=>true);
    await a.refresh();
    const intact=a.saved.saves.length===2;
    a.close();b.close();
    return {conflict,discarded,rollback,intact};
  });
  assert.deepEqual(checks,{conflict:true,discarded:true,rollback:true,intact:true});
  assert.deepEqual(errors,[]);
  console.log('Offline install, summon, reload, resume, export and two independent imports verified.');
}finally{await browser?.close();server.kill();}
