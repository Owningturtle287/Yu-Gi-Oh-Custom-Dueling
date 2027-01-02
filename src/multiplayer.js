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
  let pairingTimer,deadline,statusText,linkIndex;
  const label=()=>mode==='direct'?'Direct link':lan?'Wi-Fi room':'Home network';
  const kit='<a class="peer-kit" href="./Duel-Atlas-LAN.zip" download>Download LAN kit for PC ↓</a>';
  const $=selector=>main.querySelector(selector);
  const button=(action,text,primary=false)=>`<button data-net="${action}" class="${primary?'primary':''}">${text}</button>`;
  function clearArena(){
    arena?.destroy();arena=null;
    game?.destroy();game=null;
    if(modal.open)closeDialog();
  }
  function dispose(){
    epoch++;clearInterval(heartbeat);clearInterval(pairingTimer);
    linked=false;starting=false;
    transport?.close();transport=null;
    clearArena();
  }
  function reset(message='',prefill=''){
    dispose();
    mode=lan?'lan':'guide';format=getFormat();
    linkIndex=0;statusText='';deadline=0;
    if(!lan&&roomCode.test(prefill)){
      message='This code belongs to the local game. Scan the host’s QR code or open the Wi-Fi address on their screen.';
      prefill='';
    }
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
  function updateProgress(){
    const seconds=$('#pair-seconds');
    if(seconds)seconds.textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+'s';
    const text=$('#pair-text');
    if(text&&statusText&&text.textContent!==statusText)text.textContent=statusText;
  }
  function countdown(seconds,message,expired){
    clearInterval(pairingTimer);
    deadline=Date.now()+seconds*1000;statusText=message;
    pairingTimer=setInterval(()=>{
      if(Date.now()>=deadline){fail(expired);return;}
      updateProgress();
    },1000);
    updateProgress();
  }
  function progress(text){
    return `<div class="peer-progress"><i></i><span id="pair-text" role="status">${esc(text||statusText)}</span>
      ${deadline?'<b id="pair-seconds" aria-hidden="true"></b>':''}</div>`;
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
  function setup(){
    return `<div class="peer-setup">
      <section><h2>${icon('solo')} On the Windows PC</h2>
        <ol><li>Download the kit and choose <b>Extract All</b>.</li>
        <li>Open <b>Start Duel Atlas.cmd</b>. Leave the window open.</li>
        <li>Choose <b>Host duel</b> in the local game that opens.</li></ol>
        ${kit}</section>
      <section><h2>${icon('people')} On the other device</h2>
        <p>Join the same home Wi-Fi. Scan the room QR code with your camera and tap <b>Join room</b>.</p>
        <p>Or open the Wi-Fi address shown by the host, choose <b>Join duel</b> and enter the six digits.</p>
        ${button('mode','Use a direct link without a PC')}</section>
      </div>`;
  }
  function roomDetails(){
    const links=transport.links,link=links[linkIndex];
    const codeBlock=`<div><small>ROOM CODE</small><strong class="peer-number">${code}</strong></div>`;
    if(!link)return `<div class="peer-pair">${codeBlock}${progress('Waiting for the other player…')}
      <p>No home address found. Connect the PC to home Wi-Fi and restart the launcher. If you know its Wi-Fi address, open it on the other device and choose Join duel.</p></div>`;
    return `<div class="peer-share-room"><div class="peer-qr">
        <img src="${esc(link.image)}" alt="Scan to open this room on the other device">
        <strong>Scan to join</strong></div>
      <div class="peer-pair">${codeBlock}
        <small>Or open this address, choose Join duel and enter the code.</small>
        ${links.length>1?`<select id="peer-address" aria-label="Choose the PC’s Wi-Fi address">${links.map((l,i)=>`<option value="${i}" ${i===linkIndex?'selected':''}>${esc(l.base)}</option>`).join('')}</select>`:
          `<strong class="peer-address">${esc(link.base)}</strong>`}
        ${button('copy','Copy room link')}
      </div></div>${progress('Waiting for the other player…')}`;
  }
  function instructions(){
    if(stage==='home')return `<div class="peer-start">
      <button data-net="host">${icon('solo')}<span><strong>Host duel</strong><small>${mode==='lan'?'Show a QR code and six digits':'Create an invite on this device'}</small></span><b>→</b></button>
      <button data-net="join">${icon('people')}<span><strong>Join duel</strong><small>${mode==='lan'?'Enter the host’s room code':'Paste the host’s invite'}</small></span><b>→</b></button>
      </div>`;
    if(stage==='busy')return progress(mode==='lan'?'Opening the Wi-Fi room…':'Preparing a direct link…');
    if(stage==='joining')return progress();
    if(stage==='code')return roomDetails();
    if(stage==='join')return mode==='lan'?inputBox('Six-digit room code','connect','Join room',true):
      inputBox('1 · Paste the invite or invite link','connect','Create reply');
    if(stage==='invite')return `<div class="peer-exchange">${signalPanel('1 · Send your invite',signal,'Keep this tab open. Your opponent will send a reply.')}
      ${inputBox('2 · Paste their reply','accept','Connect')}</div>`;
    if(stage==='reply')return signalPanel('2 · Send this reply back',signal,'Keep this tab open. The host must paste your reply and tap Connect.')+progress();
    if(stage==='ready')return `<div class="peer-pair"><strong class="peer-linked" role="status">Connected · Both players are here</strong>
      <div class="peer-seats"><span>${host?'Host':'Guest'} · You <b>${ready?'Ready':'Choosing'}</b></span>
      <span>${host?'Guest':'Host'} · Rival <b>${remoteReady?'Ready':'Choosing'}</b></span></div>
      ${ready?'<p role="status">'+(remoteReady?'Dealing cards…':'Waiting for your opponent to get ready…')+'</p>':button('ready','Ready to duel',true)}
      <small>Random first turn · 8,000 LP each. The host device runs both decks. Play with someone you trust.</small></div>`;
    return '';
  }
  function draw(){
    if(!active||arena)return;
    const initial=stage==='home',guide=mode==='guide',name=format==='edison'?'Edison':'Lab';
    main.innerHTML=`<section class="screen peer-room" aria-label="Multiplayer">
      <header><div><span class="eyebrow">MULTIPLAYER · ${esc(label().toUpperCase())}</span>
      <h1>${guide?'Play over Wi-Fi':initial?mode==='direct'?'Direct link':'Local duel':stage==='ready'?'Duel lobby':host?'Host duel':'Join duel'}</h1></div>
      <div class="peer-actions">${!initial?button('back',linked?'Leave':'Cancel'):''}${button('help','How to play')}</div></header>
      <p id="peer-notice" role="alert" ${notice?'':'hidden'}>${esc(notice)}</p>
      ${guide?setup():`<div class="peer-content">
        <aside class="peer-deck">
          <div class="peer-deck-title">${icon('deck')}<strong>Your deck</strong><span>${name}</span></div>
          <label for="peer-deck">Deck source</label>
          <select id="peer-deck" ${ready?'disabled':''}><option value="">Random · 40</option>
            ${getDecks().map(d=>`<option value="${esc(d.id)}" ${d.id===selected?'selected':''}>${esc(d.name)}</option>`).join('')}</select>
          <small>${selectedDeck()?'This deck will be checked against the room format.':'A balanced deck for each duel.'}</small>
          ${initial?'<button data-action="format">Change format</button>':''}
        </aside>
        <div class="peer-connect">${instructions()}
        ${initial?`<p>${mode==='lan'?'Use the same home Wi-Fi and keep the PC launcher open.':'Exchange an invite and a reply on the same network. Some browsers and routers block direct connections.'}</p>
          ${button('mode',mode==='lan'?'Use a direct link':'Back to Wi-Fi rooms')}`:''}</div>
      </div>`}
    </section>`;
    if(guide)return;
    const address=$('#peer-address');
    if(address)address.onchange=()=>{linkIndex=Number(address.value);draw();};
    updateProgress();
    const select=$('#peer-deck');
    select.onchange=()=>{selected=select.value;input=$('#room-code')?.value||'';notice='';draw();};
    const form=$('#peer-form');
    if(form)form.onsubmit=e=>{e.preventDefault();input=$('#room-code').value.trim();interact(form.dataset.submit);};
    const output=$('#peer-output');if(output)output.onclick=()=>output.select();
  }
  function help(){
    showDialog(`${dialogHeader('Play on two devices')}
      <h3>Home Wi-Fi · recommended</h3>
      <p>On a Windows x64 PC, download the LAN kit, choose Extract All and double-click <b>Start Duel Atlas.cmd</b>. The release includes Node.js. Allow access on private networks only. Keep this window open.</p>
      <p>If the game does not open, use the PC link printed in the window. On Mac or Linux, install Node.js 22+ and run <code>node local-host.mjs</code> in the extracted folder.</p>
      ${lan?'':kit}
      <p>Choose Host duel. The other player scans the QR code or opens the Wi-Fi address on that screen. If it fails, try another listed address. Avoid guest Wi-Fi. Both players choose the same format and tap Ready to duel.</p>
      <p>The room uses local HTTP. Use trusted Wi-Fi and avoid port forwarding. Press Ctrl+C in the launcher to stop. Decks are saved by site. Export and import a deck backup to move it.</p>
      <h3>Direct link · without a PC</h3>
      <p>The host sends an invite. The guest opens it and creates a reply. The host pastes the reply in the original tab and taps Connect. Keep both tabs open. Pairing details are private. If the browsers cannot connect, start a Wi-Fi room on a PC.</p>
      <button data-action="close">Done</button>`,'peer-help');
  }
  function send(frame){transport?.send(frame);}
  function callbacks(id){
    return {
      lost:message=>{if(active&&epoch===id)fail(message);},
      open:()=>{
        if(!active||epoch!==id)return;
        countdown(12,'Link open. Checking the other game…','The other game did not answer. Reopen the room on both devices.');
        stage='joining';draw();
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
      clearInterval(pairingTimer);deadline=0;statusText='';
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
    if(action==='help'){help();return;}
    if(action==='mode'){mode=mode==='direct'?(lan?'lan':'guide'):'direct';draw();return;}
    if(action==='join'){host=false;stage='join';draw();$('#room-code').focus();return;}
    if(action==='copy'){await copy(stage==='code'?transport.links[linkIndex].url:signal);return;}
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
        if(epoch===id&&!linked&&stage==='invite'){
          stage='joining';
          countdown(30,'Reply accepted. Connecting to your opponent…','Direct connection timed out. Use a Wi-Fi room or start a fresh invite.');
          draw();
        }
        return;
      }
      if(!['host','connect'].includes(action))return;
      host=action==='host';stage='busy';draw();
      if(mode==='lan'){
        if(!host&&!roomCode.test(input))throw Error('Enter the six digits shown on the host.');
        const t=await roomLink(host?null:input,callbacks(id));
        if(id!==epoch){t.close();return;}
        transport=t;code=t.code;stage=host?'code':'joining';
        if(!host)countdown(18,'Joining the local room…','No answer from the host. Check that the game and launcher are open.');
      }else{
        transport=directLink(callbacks(id));
        if(host){
          const offer=await transport.invite();
          if(id!==epoch)return;
          signal=linkTo(offer);stage='invite';
        }else{
          const reply=await transport.reply(input);
          if(id!==epoch)return;
          if(linked||stage==='joining')return;
          signal=reply;stage='reply';
          countdown(120,'Waiting for the host to connect…','No confirmation from the host. Try a Wi-Fi room or ask for a fresh invite.');
        }
      }
      if(!linked)draw();
    }catch(e){
      if(epoch!==id)return;
      if(action==='accept'){draw();report('Check your reply. Paste the complete reply from the second device.');return;}
      const previous=mode;
      reset(e.name==='TypeError'?'Connection failed. Check Wi-Fi and try a fresh room.':e.message);
      if(action==='connect'&&previous==='lan'){stage='join';draw();$('#room-code').focus();}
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
