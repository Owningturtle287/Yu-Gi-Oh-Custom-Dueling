import {VERSION} from './core.js';

// Manual, out-of-band signaling. Only one data channel, no media, STUN or TURN.
// The offer lives in the URL fragment so opening a link never sends it to Pages.
const prefix='DA1-',limit=2_000_000;
export function signalText(description){
  const data=JSON.stringify({version:VERSION,type:description.type,sdp:description.sdp});
  return prefix+btoa(String.fromCharCode(...new TextEncoder().encode(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function readSignal(input,type){
  const value=String(input).trim().split('#multiplayer/').at(-1);
  const invalid=()=>Error('Paste the complete '+(type==='offer'?'invite':'reply')+' from the other device.');
  if(!value.startsWith(prefix)||value.length>32000)throw invalid();
  let data;
  try{
    const bytes=Uint8Array.from(atob(value.slice(prefix.length).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    data=JSON.parse(new TextDecoder().decode(bytes));
  }catch{throw invalid();}
  if(data?.version!==VERSION)throw Error('Both devices need Duel Atlas v'+VERSION+'. Refresh the older game.');
  if(data.type!==type||typeof data.sdp!=='string'||!/^m=application /m.test(data.sdp)||/^m=(?!application )/m.test(data.sdp))throw invalid();
  return {type,sdp:data.sdp};
}

export function directLink({open,receive,lost}){
  if(!globalThis.RTCPeerConnection)throw Error('This browser cannot start a direct link. Use the local host option on home Wi-Fi.');
  const pc=new RTCPeerConnection({iceServers:[]});
  let channel,buffer='',closed=false,grace,timeout;
  function close(){
    closed=true;clearTimeout(grace);clearTimeout(timeout);
    channel?.close();pc.close();
  }
  function fail(){
    if(closed)return;
    close();lost('Direct link ended. Keep both games open on the same Wi-Fi, or try a local room.');
  }
  function watch(){
    clearTimeout(grace);
    if(pc.connectionState==='failed'||pc.connectionState==='closed')fail();
    if(pc.connectionState==='disconnected')grace=setTimeout(fail,30000);
  }
  pc.onconnectionstatechange=watch;
  function attach(data){
    if(channel||data.label!=='atlas'){data.close();return;}
    channel=data;
    data.onclose=data.onerror=fail;
    let connected=false;
    const connect=()=>{
      if(closed||connected)return;
      connected=true;clearTimeout(timeout);open();
    };
    data.onopen=connect;
    data.onmessage=e=>{
      if(closed)return;
      try{
        if(typeof e.data!=='string'||!['+','.'].includes(e.data[0]))throw Error();
        buffer+=e.data.slice(1);
        if(buffer.length>limit)throw Error();
        if(e.data[0]==='.'){
          const frame=JSON.parse(buffer);buffer='';receive(frame);
        }
      }catch{fail();}
    };
    if(data.readyState==='open')connect();
  }
  pc.ondatachannel=event=>attach(event.channel);
  async function gather(description){
    await pc.setLocalDescription(description);
    if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
      const done=()=>{clearTimeout(wait);pc.removeEventListener('icegatheringstatechange',check);resolve();};
      const check=()=>{if(pc.iceGatheringState==='complete')done();};
      const wait=setTimeout(done,6000);
      pc.addEventListener('icegatheringstatechange',check);check();
    });
    if(closed)throw Error('Connection closed.');
    if(!pc.localDescription?.sdp.includes('a=candidate:'))throw Error('No local network found. Check Wi-Fi and local network permissions, or use a local room.');
    return signalText(pc.localDescription);
  }
  return {
    async invite(){
      attach(pc.createDataChannel('atlas',{ordered:true}));
      return gather(await pc.createOffer());
    },
    async reply(input){
      await pc.setRemoteDescription(readSignal(input,'offer'));
      return gather(await pc.createAnswer());
    },
    async accept(input){
      await pc.setRemoteDescription(readSignal(input,'answer'));
      if(channel?.readyState!=='open')timeout=setTimeout(fail,30000);
    },
    send(frame){
      if(closed||channel?.readyState!=='open')return fail();
      const data=JSON.stringify(frame);
      if(data.length>limit||channel.bufferedAmount>4*limit)return fail();
      try{
        // Stay below the small message limits used on some mobile browsers.
        for(let i=0;i<data.length;){
          let end=Math.min(i+3500,data.length);
          if(end<data.length&&/[\uD800-\uDBFF]/.test(data[end-1]))end--;
          channel.send((end===data.length?'.':'+')+data.slice(i,end));i=end;
        }
      }catch{fail();}
    },close
  };
}

// The optional LAN launcher hosts the whole site. Same-origin POST and a
// single event stream per seat work even when the router blocks multicast ICE.
export async function roomLink(code,{open,receive,lost}){
  async function post(path,body){
    const res=await fetch('./_duel/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error(res.status===409?'Room unavailable. Check the code and ask the host to open a new room.':'Cannot reach the local host. Check your Wi-Fi.');
    return res;
  }
  const room=await (await post(code?'join':'create',{code})).json();
  const auth={code:room.code,token:room.token};
  const events=new EventSource('./_duel/events?'+new URLSearchParams(auth));
  let closed=false,sending=Promise.resolve();
  function close(){
    if(closed)return;
    closed=true;events.close();
    post('leave',auth).catch(()=>{});
  }
  function fail(){
    if(closed)return;
    close();lost('The local room closed. Check Wi-Fi and start a new room.');
  }
  events.onerror=fail;
  events.onmessage=e=>{
    if(closed)return;
    try{
      const packet=JSON.parse(e.data);
      if(packet.type==='linked')open();
      else if(packet.type==='message')receive(packet.frame);
      else fail();
    }catch{fail();}
  };
  return {code:room.code,close,send(frame){
    sending=sending.then(()=>{if(!closed)return post('send',{...auth,frame});}).catch(fail);
  }};
}
