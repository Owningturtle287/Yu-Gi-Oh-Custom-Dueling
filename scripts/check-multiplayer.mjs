// Two isolated devices. Use the real rules pack, room server and browser data
// channels. No signaling service, card API, or synthetic engine actions.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {localHost} from './local-host.mjs';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';
import {edisonCatalog} from '../src/duel/edison.js';
import {createDeck,STORAGE_KEY} from '../src/core.js';

const catalog=await loadSoloCatalog(async url=>new Response(await readFile(url)));
const normals=edisonCatalog(catalog.cards).filter(c=>c.type==='Normal Monster'&&c.level<=4&&c.atk>=1000);
const safari=process.env.BROWSER==='webkit';
const browser=await (safari?webkit:chromium).launch(safari?{}:{
  executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-features=WebRtcHideLocalIpsWithMdns']
});
const server=localHost('dist',{addresses:()=>['192.168.1.23','10.0.1.1']});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port+'/';
const errors=[];
async function device(phone,direct){
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:800},
    serviceWorkers:'block',reducedMotion:'reduce',hasTouch:phone,isMobile:phone});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message));
  const deck=createDeck(phone?'Pocket':'Desktop','local');
  deck.sections.main=normals.slice(phone?40:0,phone?80:40).map(card=>({card,quantity:1}));
  await page.addInitScript(({deck,key,direct})=>{
    localStorage.setItem(key,JSON.stringify({version:1,decks:[deck]}));
    localStorage.setItem('duel-atlas.solo-config.v1',JSON.stringify({animations:false}));
    if(!direct){
      // Emulate a Wi-Fi HTTP origin even though tests run on loopback.
      for(const key of ['subtle','randomUUID'])Object.defineProperty(crypto,key,{value:undefined});
    }
  },{deck,key:STORAGE_KEY,direct});
  await page.route('https://**/*',route=>route.abort());
  if(direct)await page.route(origin,route=>route.fulfill({path:'dist/index.html',contentType:'text/html'}));
  await page.goto(origin+'#multiplayer',{waitUntil:'domcontentloaded'});
  if(direct){
    await page.waitForSelector('.peer-setup .peer-kit');
    await page.click('[data-net=mode]');
  }
  await page.waitForSelector('[data-net=host]');
  return page;
}
async function play(direct){
  const devices=await Promise.all([device(false,direct),device(true,direct)]);
  const [host,guest]=direct?[...devices].reverse():devices;
  try{
    await host.click('[data-net=host]');
    const invite=direct?await host.locator('#peer-output').inputValue():await host.textContent('.peer-number');
    if(direct){
      assert.ok(invite.startsWith(origin+'#multiplayer/DA1-'));
      await guest.goto(invite);
      await guest.waitForSelector('#room-code');
    }else{
      assert.match(invite,/^\d{6}$/);
      assert.match(await host.textContent('#pair-text'),/Waiting/);
      await host.waitForFunction(()=>document.querySelector('.peer-qr img')?.naturalWidth>100);
      const address=host.locator('#peer-address');
      assert.match(await address.locator('option:checked').textContent(),/192\.168\.1\.23/);
      await address.selectOption('1');
      assert.match(await address.locator('option:checked').textContent(),/10\.0\.1\.1/);
      await guest.tap('[data-net=join]');
      await guest.fill('#room-code','000000');
      await guest.click('#peer-form button');
      await guest.waitForSelector('#peer-notice:visible');
      // Follow the QR fragment on the test server. It fills the form without
      // claiming a seat until the guest confirms.
      await guest.goto(origin+'#multiplayer/'+invite);
      await guest.waitForFunction(code=>document.querySelector('#room-code')?.value===code,invite);
    }
    await guest.click('#peer-form button');
    if(direct){
      const reply=await guest.locator('#peer-output').inputValue();
      assert.ok(reply.startsWith('DA1-'));
      assert.match(await guest.textContent('#pair-text'),/Waiting for the host/);
      assert.match(await guest.textContent('#pair-seconds'),/^[0-9]+s$/);
      await host.fill('#room-code',reply);
      await host.tap('#peer-form button');
    }
    for(const p of devices){
      await p.waitForSelector('.peer-linked');
      await p.waitForSelector('[data-net=ready]');
      await p.selectOption('#peer-deck','local');
      await p.click('[data-net=ready]');
    }
    const turn=async()=>{
      for(const p of devices)await p.waitForSelector('.duel-arena[data-moving=false]');
      const active=await host.locator('.duel-table[data-active="0"]').count()?host:guest;
      await active.waitForSelector('[data-duel=end]:enabled');
      return active;
    };
    const first=await turn(),second=first===host?guest:host;
    assert.equal(await first.locator('.duel-hand-card').count(),6);
    assert.equal(await second.locator('.duel-hand-card').count(),5);
    async function summon(actor,rival){
      const card=actor.locator('.duel-hand-card').first();
      const name=await card.textContent();
      assert.ok(name&&!((await rival.locator('body').innerText()).includes(name)));
      if(actor===devices[1])await card.tap();else await card.click();
      await actor.locator('[data-duel-group]').filter({hasText:'Normal Summon'}).first().click();
      await actor.waitForSelector('.player-side .monster-zones button.occupied');
      await rival.waitForSelector('.opponent-side .monster-zones button.occupied');
    }
    await summon(first,second);
    await first.click('[data-duel=end]');
    await second.waitForSelector('[data-duel=end]:enabled');
    await summon(second,first);
    await guest.click('.duel-menu-button');
    await guest.click('[data-duel=surrender]');
    await guest.click('[data-duel=confirm-surrender]');
    for(const p of devices){
      await p.waitForSelector('[data-duel=peer-lobby]:enabled');
      assert.match(await p.locator('.duel-prompt').textContent(),p===host?/Victory/:/Defeat/);
      await p.click('[data-duel=peer-lobby]');
      await p.selectOption('#peer-deck','');
      await p.click('[data-net=ready]');
    }
    for(const p of devices)await p.waitForSelector('.duel-arena[data-moving=false]');
    await host.click('.duel-menu-button');
    await host.click('[data-duel=peer-leave]');
    await host.click('#peer-exit');
    await guest.waitForSelector('#peer-notice:visible');
    for(const p of devices)await p.waitForSelector(direct?'.peer-setup .peer-kit':'[data-net=host]');
    assert.deepEqual(errors,[]);
    console.log(direct?'Direct WebRTC':'Wi-Fi room','passed · two seats, hidden hand, both summons, turn, surrender, random rematch, leave.');
  }catch(error){
    for(const p of devices)console.log((await p.locator('body').innerText()).slice(-460));
    console.error(errors);throw error;
  }finally{for(const p of devices)await p.close();}
}
try{
  await play(false);
  if(!safari&&process.env.LAN_ONLY!=='1')await play(true);
}finally{
  await browser.close();
  server.close();
  server.closeAllConnections();
}
