import {VERSION} from './core.js';
import {icon} from './icons.js';
import {directLink,roomLink} from './peer-link.js';
import {deckIds,readPeerDeck,hostGame} from './duel/peer-match.js';
import {generateDeck,defaultSide} from './duel/decks.js';
import {createSoloController} from './duel/ui.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const roomCode=/^\d{6}$/;
const linkTo=token=>location.href.split('#')[0]+'#multiplayer/'+token;
const unavailable='The link ended. Keep both tabs open and pair again to play.';
const noDeck='The offline card pack could not load. Reconnect, then retry.';

// The wire format uses catalog references instead of repeatedly sending card
// text and art. No network value can supply a URL for a catalog card.
function encodeView(view,index){
  // A name declaration can include the entire catalog. The choice options
  // are the same list as the local actions and need to travel only once.
  const board=view.choice?{...view,choice:{...view.choice,options:undefined}}:view;
  return JSON.stringify(board,(key,v)=>(key==='card'||key==='effectCard')&&index.has(v?.id)?{catalog:v.id}:v);
}
function decodeView(json,index){
  if(typeof json!=='string'||json.length>1400000)throw Error('Invalid board.');
  const view=JSON.parse(json,(key,v)=>{
    if(key==='__proto__'||key==='constructor'||key==='prototype')throw Error('Invalid board.');
    if((key==='card'||key==='effectCard')&&v?.catalog){
      const card=index.get(v.catalog);if(!card)throw Error('Card packs do not match.');
      return card;
    }
    if((key==='card'||key==='effectCard')&&v&&typeof v==='object'){
      // Tokens and face-down placeholders have no remote artwork.
      return {id:Number.isSafeInteger(v.id)?v.id:0,name:String(v.name).slice(0,120),type:'Token',desc:'',card_images:[]};
    }
    if(typeof v==='string'&&/["<>]/.test(v))return v.replaceAll('"','”').replaceAll('<','‹').replaceAll('>','›');
    return v;
  });
  if(!view?.peer||!Number.isSafeInteger(view.revision)||view.players?.length!==2||
    !Array.isArray(view.actions?.[0])||!Array.isArray(view.log))throw Error('Invalid board.');
  if(view.choice)view.choice.options=view.actions[0];
  return view;
}

export function createMultiplayer(options){
  const {main,modal,getDecks,getFormat,getCatalog,closeDialog,showDialog,dialogHeader,toast}=options;
  const lan=!!document.querySelector('meta[name="duel-lan"]');
  let active=false,mode,stage,host,code,signal,input,notice,selected='',transport,arena,game;
  let catalogRequest,epoch=0,heartbeat,lastSeen,ready,remoteReady,deck,remoteDeck,cards,index,format,linked,round,starting;
  const label=()=>mode==='lan'?'Wi-Fi room':'Direct link';
  const $=selector=>main.querySelector(selector);
  const button=(action,text,primary=false)=>`<button data-net="${action}" class="${primary?'primary':''}">${text}</button>`;
  function clearArena(){
    arena?.destroy();arena=null;
    game?.destroy();game=null;
    if(modal.open)closeDialog();
  }
  function dispose(){
    epoch++;clearInterval(heartbeat);
    linked=false;starting=false;
    transport?.close();transport=null;
    clearArena();
  }
  function reset(message='',prefill=''){
    dispose();
    mode=lan?'lan':'direct';format=getFormat();
    signal='';code='';input=prefill;notice=message;host=false;
    if(prefill.startsWith('DA1-'))mode='direct';
    stage=prefill?'join':'home';
    ready=remoteReady=false;deck=remoteDeck=null;round=0;
    draw();
  }
  function fail(message=unavailable){
    if(active)reset(message);
  }
  function report(message){
    notice=message;
    const el=$('#peer-notice');
    if(el){el.textContent=message;el.hidden=!message;}
  }
  function selectedDeck(){
    return selected?getDecks().find(d=>d.id===selected):null;
  }
  function signalPanel(title,value,help){
    return `<div class="peer-signal"><label for="peer-output">${title}</label>
      <textarea id="peer-output" readonly rows="2" spellcheck="false">${esc(value)}</textarea>
      <div class="peer-actions">${button('copy','Copy '+(stage==='reply'?'reply':'invite'),true)}
      ${navigator.share?button('share','Share'):''}</div><small>${help}</small></div>`;
  }
  function inputBox(title,action,text,short=false){
    return `<form id="peer-form" data-submit="${action}"><label for="room-code">${title}</label>
      ${short?`<input id="room-code" autocomplete="one-time-code" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" placeholder="000000" value="${esc(input)}" required>`:
        `<textarea id="room-code" rows="2" maxlength="33000" spellcheck="false" autocapitalize="off" placeholder="Paste here" required>${esc(input)}</textarea>`}
      <button type="submit" class="primary">${text} →</button></form>`;
  }
  function instructions(){
    if(stage==='home')return `<div class="peer-start">
      <button data-net="host">${icon('solo')}<span><strong>Host duel</strong><small>${mode==='lan'?'Create a six-digit room code':'Create an invite on this device'}</small></span><b>→</b></button>
      <button data-net="join">${icon('people')}<span><strong>Join duel</strong><small>${mode==='lan'?'Enter the host’s room code':'Paste the host’s invite'}</small></span><b>→</b></button>
      </div>`;
    if(stage==='busy')return '<p role="status">Preparing the link…</p>';
    if(stage==='joining')return '<p role="status">Connecting to the other player…</p>';
    if(stage==='code')return `<div class="peer-pair"><div><small>ROOM CODE</small><strong class="peer-number">${code}</strong></div>
      <p>On the other device, open this same local address and choose <b>Join duel</b>. Keep this tab open.</p>
      ${location.hostname==='localhost'||location.hostname==='127.0.0.1'?'<small>Use the Wi-Fi address printed by the launcher on the other device.</small>':button('copy','Copy room link')}</div>`;
    if(stage==='join')return mode==='lan'?inputBox('Six-digit room code','connect','Join room',true):
      inputBox('1 · Paste the invite or invite link','connect','Create reply');
    if(stage==='invite')return `<div class="peer-exchange">${signalPanel('1 · Send your invite',signal,'Keep this tab open. Your opponent will send a reply.')}
      ${inputBox('2 · Paste their reply','accept','Connect')}</div>`;
    if(stage==='reply')return signalPanel('2 · Send this reply back',signal,'Stay here. The host pastes this reply and taps Connect.');
    if(stage==='ready')return `<div class="peer-pair">
      <div class="peer-seats"><span>${host?'Host':'Guest'} · You <b>${ready?'Ready':'Choosing'}</b></span>
      <span>${host?'Guest':'Host'} · Rival <b>${remoteReady?'Ready':'Choosing'}</b></span></div>
      ${ready?'<p role="status">'+(remoteReady?'Dealing cards…':'Waiting for your opponent to get ready…')+'</p>':button('ready','Ready to duel',true)}
      <small>Random first turn · 8,000 LP each. The host device runs both decks. Play with someone you trust.</small></div>`;
    return '';
  }
  function draw(){
    if(!active||arena)return;
    const initial=stage==='home',name=format==='edison'?'Edison':'Lab';
    main.innerHTML=`<section class="screen peer-room" aria-label="Multiplayer">
      <header><div><span class="eyebrow">MULTIPLAYER · ${esc(label().toUpperCase())}</span>
      <h1>${initial?'Local duel':stage==='ready'?'Duel lobby':host?'Host duel':'Join duel'}</h1></div>
      <div class="peer-actions">${!initial?button('back',linked?'Leave':'Cancel'):''}${button('help','How to play')}</div></header>
      <p id="peer-notice" role="alert" ${notice?'':'hidden'}>${esc(notice)}</p>
      <div class="peer-content">
        <aside class="peer-deck">
          <div class="peer-deck-title">${icon('deck')}<strong>Your deck</strong><span>${name}</span></div>
          <label for="peer-deck">Deck source</label>
          <select id="peer-deck" ${ready?'disabled':''}><option value="">Random · 40</option>
            ${getDecks().map(d=>`<option value="${esc(d.id)}" ${d.id===selected?'selected':''}>${esc(d.name)}</option>`).join('')}</select>
          <small>${selectedDeck()?'This deck will be checked against the room format.':'A balanced deck for each duel.'}</small>
          ${initial?'<button data-action="format">Change format</button>':''}
        </aside>
        <div class="peer-connect">${instructions()}
        ${initial?`<p>${mode==='lan'?'Both players open the same launcher address. Use trusted Wi-Fi only.':'Connect on the same Wi-Fi or hotspot. Exchange one invite and one reply, then play directly.'}</p>
          ${lan?button('mode',mode==='lan'?'Use a direct invite':'Use a room code'):button('help-lan','Prefer a short room code?')}</div>`:'</div>'}
      </div>
    </section>`;
    const select=$('#peer-deck');
    select.onchange=()=>{selected=select.value;input=$('#room-code')?.value||'';notice='';draw();};
    const form=$('#peer-form');
    if(form)form.onsubmit=e=>{e.preventDefault();input=$('#room-code').value.trim();interact(form.dataset.submit);};
    const output=$('#peer-output');if(output)output.onclick=()=>output.select();
  }
  function help(local=false){
    showDialog(`${dialogHeader(local?'Wi-Fi rooms':'Play on two devices')}
      ${!local?`<h3>Direct invite</h3>
        <p>Join the same Wi-Fi or personal hotspot. The host sends an invite. The guest opens it or pastes it under Join duel, then sends the reply back. Paste the reply on the original host tab. Both players tap Ready.</p>
        <p>Keep your codes private. They contain network connection details. If direct pairing fails, allow local network access or use a Wi-Fi room.</p>`:''}
      <h3>Local host · six-digit codes</h3>
      <p>On a computer with Node.js 22 or newer, extract the host kit and run <code>node local-host.mjs</code> in that folder. Windows users can open <b>Start Duel Atlas.cmd</b>.</p>
      <p>Open the printed Wi-Fi address on both devices. Select Host duel on one and Join duel on the other. Use trusted home Wi-Fi only. The local address uses HTTP. Keep the launcher open and avoid port forwarding.</p>
      <p>Decks are saved by site. Export and import a deck backup to move it to a local address.</p>
      ${lan?'':'<a class="peer-kit" href="./Duel-Atlas-LAN.zip" download>Download local host kit ↓</a>'}
      <button data-action="close">Done</button>`,'peer-help');
  }
  function send(frame){transport?.send(frame);}
  function callbacks(id){
    return {
      lost:message=>{if(active&&epoch===id)fail(message);},
      open:()=>{
        if(!active||epoch!==id)return;
        lastSeen=Date.now();
        send({type:'hello',version:VERSION,host,format});
        heartbeat=setInterval(()=>{
          if(Date.now()-lastSeen>50000){fail();return;}
          send({type:'ping'});
        },8000);
      },
      receive:frame=>{
        if(!active||epoch!==id)return;
        lastSeen=Date.now();
        try{receive(frame);}catch{fail('The other device sent an invalid update. Start a new room.');}
      }
    };
  }
  function showFrame(view){
    if(!arena){
      if(view.revision!==0)throw Error('Bad initial frame.');
      stage='duel';
      arena=createSoloController({...options,dbFactory:null,getCards:()=>cards,defaultResponse:'auto',
        peer:{label:label(),command:move=>host?submit(0,move):send({type:'move',round,move}),
          error:()=>fail('Could not display the duel. Pair again to restart.'),
          leave:leavePrompt,again:again}});
    }
    arena.displayPeerFrame(view);
  }
  function publish(){
    const local=game.view(0),data=encodeView(game.view(1),index);
    send({type:'board',round,data});
    if(active&&linked){showFrame(local);if(local.winner!==null)finishRound();}
  }
  function submit(seat,move){
    if(!game)return;
    try{
      if(game.advance(seat,move))publish();
      else if(!game.finished()&&move?.revision===game.view(0).revision)fail('The move was rejected. Pair again to restart.');
    }catch{fail('The rules engine could not continue this duel.');}
  }
  async function begin(){
    if(!host||!ready||!remoteReady||starting||game)return;
    starting=true;
    const id=epoch;
    try{
      const match=await hostGame([deck,remoteDeck],cards,format);
      if(id!==epoch||!active){match.destroy();return;}
      game=match;publish();
    }catch(error){if(epoch===id)fail(error.message);}
    finally{if(epoch===id)starting=false;}
  }
  function again(){
    if(!arena||arena.getMatch()?.winner===null)return;
    clearArena();stage='ready';ready=false;deck=null;
    draw();
  }
  function receive(frame){
    if(frame.type==='hello'&&!linked){
      if(frame.host===host||frame.version!==VERSION){fail('Both players need the same game version. Refresh both devices.');return;}
      if(frame.format!==format){fail('Different formats. Choose the same format on both devices, then reconnect.');return;}
      linked=true;stage='ready';notice='';draw();return;
    }
    if(!linked)throw Error('Expected handshake.');
    if(frame.type==='ping')return;
    if(frame.type==='leave'){fail('Your opponent left the room.');return;}
    if(frame.type==='ready'){
      if(frame.round!==round||remoteReady)return;
      // A slow host can still be loading the pack. hostGame validates both lists before dealing.
      if(host)remoteDeck=frame.deck;
      remoteReady=true;draw();begin();return;
    }
    if(frame.round!==round)return;
    if(host&&frame.type==='move')submit(1,frame.move);
    if(!host&&frame.type==='board'&&ready&&remoteReady){
      const view=decodeView(frame.data,index);
      showFrame(view);
      if(view.winner!==null)finishRound();
    }
  }
  function finishRound(){
    round++;ready=remoteReady=false;remoteDeck=deck=null;
  }
  function leavePrompt(after){
    if(!active)return;
    showDialog(`${dialogHeader('Leave this room?')}<p>This disconnects both players. A multiplayer duel cannot be resumed.</p><div class="dialog-actions"><button data-action="close">Stay</button><button id="peer-exit" class="danger">Leave room</button></div>`,'peer-confirm');
    modal.querySelector('#peer-exit').onclick=()=>{
      send({type:'leave'});reset();if(typeof after==='function')after();
    };
  }
  async function copy(value){
    try{await navigator.clipboard.writeText(value);toast('Copied. Send it to the other player.');}
    catch{
      const area=$('#peer-output')||document.createElement('textarea');
      if(!area.isConnected){area.value=value;$('.peer-connect').append(area);}
      area.focus();area.select();
      if(document.execCommand?.('copy'))toast('Copied.');
      else report('Select and copy the highlighted text.');
    }
  }
  async function interact(action){
    if(!active)return;
    notice='';
    if(action==='back'){if(linked)leavePrompt();else reset();return;}
    if(action==='help'||action==='help-lan'){help(action==='help-lan');return;}
    if(action==='mode'){mode=mode==='lan'?'direct':'lan';draw();return;}
    if(action==='join'){host=false;stage='join';draw();$('#room-code').focus();return;}
    if(action==='copy'){await copy(stage==='code'?linkTo(code):signal);return;}
    if(action==='share'){try{await navigator.share({text:signal});}catch(e){if(e.name!=='AbortError')await copy(signal);}return;}
    if(action==='ready'){
      const current=epoch;
      if(!cards){
        report('Loading the card pack…');
        await catalogRequest;
        if(current!==epoch||ready||!active)return;
        if(!cards){report(noDeck);return;}
      }
      notice='';
      try{
        const chosen=selectedDeck()||generateDeck(cards,{...defaultSide(),format});
        deck=deckIds(chosen);readPeerDeck(deck,cards,format);
        ready=true;send({type:'ready',round,...(!host?{deck}:{})});draw();begin();
      }catch(e){report(e.message);}
      return;
    }
    const id=epoch;
    try{
      if(action==='accept'){
        const submit=$('#peer-form button');
        if(submit.disabled)return;
        submit.disabled=true;
        await transport.accept(input);
        if(epoch===id&&!linked){stage='joining';draw();}
        return;
      }
      if(!['host','connect'].includes(action))return;
      host=action==='host';stage='busy';draw();
      if(mode==='lan'){
        if(!host&&!roomCode.test(input))throw Error('Enter the six digits shown on the host.');
        const t=await roomLink(host?null:input,callbacks(id));
        if(id!==epoch){t.close();return;}
        transport=t;code=t.code;stage=host?'code':'joining';
      }else{
        transport=directLink(callbacks(id));
        if(host){
          const offer=await transport.invite();
          if(id!==epoch)return;
          signal=linkTo(offer);stage='invite';
        }else{
          const reply=await transport.reply(input);
          if(id!==epoch)return;
          signal=reply;stage='reply';
        }
      }
      if(!linked)draw();
    }catch(e){
      if(epoch!==id)return;
      if(action==='accept'){draw();report('Check your reply. Paste the complete reply from the second device.');return;}
      reset(e.name==='TypeError'?'Cannot reach the local host. Check your Wi-Fi.':e.message);
      if(action==='connect'){stage='join';draw();$('#room-code').focus();}
    }
  }
  main.addEventListener('click',event=>{
    const target=event.target.closest('[data-net]');
    if(active&&target&&!target.disabled)interact(target.dataset.net);
  });
  return {
    enter(prefill=''){
      active=true;cards=null;reset('',prefill);
      catalogRequest=getCatalog().then(data=>{
        if(!active)return;
        if(!data?.length)throw Error(noDeck);
        cards=data;index=new Map(data.map(c=>[c.id,c]));
      }).catch(()=>{if(active)report(noDeck);});
    },
    leave(){if(!active)return;active=false;dispose();},
    connected:()=>active&&linked,
    engaged:()=>active&&(linked||!!transport),
    leavePrompt,duelMenu:()=>arena?.duelMenu()
  };
}
