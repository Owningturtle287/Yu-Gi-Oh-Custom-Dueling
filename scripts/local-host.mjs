// Standalone local host. Only Node built-ins, no accounts or stored games.
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {extname,resolve,sep} from 'node:path';
import {randomBytes,randomInt} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.md':'text/plain'};
const seat=()=>({token:randomBytes(24).toString('hex'),stream:null});
const send=(player,event)=>player.stream?.write('data: '+JSON.stringify(event)+'\n\n');

export function localHost(folder){
  const root=resolve(folder),rooms=new Map(),limits=new Map();
  function end(room){
    if(!rooms.delete(room.code))return;
    for(const p of room.seats){send(p,{type:'left'});p.stream?.end();}
  }
  const sweep=setInterval(()=>{
    limits.clear();
    for(const room of rooms.values()){
      if(Date.now()-room.last>600000){end(room);continue;}
      for(const p of room.seats)p.stream?.write(': alive\n\n');
    }
  },15000);
  sweep.unref();
  const server=createServer(async(req,res)=>{
    const error=status=>res.writeHead(status).end();
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    try{
      const url=new URL(req.url,'http://localhost');
      const path=decodeURIComponent(url.pathname);
      if(!path.startsWith('/_duel/')){
        if(req.method!=='GET'&&req.method!=='HEAD')return error(405);
        const file=await realpath(resolve(root,'.'+(path==='/'?'/index.html':path)));
        if(!file.startsWith(root+sep)||!types[extname(file)])return error(404);
        let bytes=await readFile(file);
        if(file===resolve(root,'index.html'))bytes=Buffer.from(bytes.toString().replace('<head>','<head><meta name="duel-lan" content="1">'));
        res.writeHead(200,{'Content-Type':types[extname(file)]}).end(bytes);return;
      }
      if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return error(403);
      const events=path==='/_duel/events';
      let body;
      if(events){
        if(req.method!=='GET')return error(405);
        body=Object.fromEntries(url.searchParams);
      }else{
        if(req.method!=='POST'||req.headers['content-type']!=='application/json')return error(400);
        const parts=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>3000000)return error(413);parts.push(chunk);}
        body=JSON.parse(Buffer.concat(parts).toString());
      }
      const json=value=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(value));
      if(path==='/_duel/create'||path==='/_duel/join'){
        const address=req.socket.remoteAddress,n=(limits.get(address)||0)+1;
        limits.set(address,n);if(n>20)return error(429);
        const player=seat();let code=body.code;
        if(path==='/_duel/create'){
          if(rooms.size>=64)return error(429);
          do{code=String(randomInt(100000,1000000));}while(rooms.has(code));
          rooms.set(code,{code,seats:[player],last:Date.now()});
        }else{
          const room=rooms.get(code);
          if(!room||room.seats.length!==1)return error(409);
          room.seats.push(player);
        }
        return json({code,token:player.token});
      }
      const room=rooms.get(body.code),player=room?.seats.find(p=>p.token===body.token);
      if(!player)return error(403);
      const other=room.seats.find(p=>p!==player);
      room.last=Date.now();
      if(events){
        if(player.stream)return error(409);
        res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});
        res.write(': joined\n\n');player.stream=res;
        res.on('close',()=>end(room));
        if(other?.stream)for(const p of room.seats)send(p,{type:'linked'});
        return;
      }
      if(path==='/_duel/leave'){end(room);return error(204);}
      if(path!=='/_duel/send'||!other?.stream||!player.stream)return error(409);
      if(other.stream.writableLength>4000000){end(room);return error(429);}
      send(other,{type:'message',frame:body.frame});error(204);
    }catch{if(!res.headersSent)error(404);}
  });
  server.on('close',()=>clearInterval(sweep));
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const folder=fileURLToPath(new URL(import.meta.url.endsWith('/scripts/local-host.mjs')?'../dist/':'./dist/',import.meta.url));
  const port=Number(process.env.PORT||4173);
  await readFile(resolve(folder,'index.html'));
  const server=localHost(folder);
  server.listen(port,'0.0.0.0',()=>{
    console.log('Duel Atlas · Keep this window open on your trusted home network.');
    console.log('Open the same address on both devices. No port forwarding needed.');
    let interfaces;
    try{ interfaces=networkInterfaces(); }catch{ console.warn("Could not list addresses. Use this device’s local Wi-Fi address on port "+port+"."); }
    for(const nic of Object.values(interfaces||{}).flat()){
      if(!nic.internal&&nic.family==='IPv4')console.log('http://'+nic.address+':'+port+'/#multiplayer');
    }
    console.log('This computer only: http://localhost:'+port+'/#multiplayer   ·   Ctrl+C to stop');
  });
}
