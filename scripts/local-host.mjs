// Standalone local host. Generate room links on this machine only.
import {existsSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {isIPv4} from 'node:net';
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {extname,resolve,sep} from 'node:path';
import {randomBytes,randomInt} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const bundled=existsSync(new URL('./qr.mjs',import.meta.url));
const {default:qr}=await import(bundled?'./qr.mjs':'qrcode-generator');

function privateIP(address){
  if(!isIPv4(address))return false;
  const [a,b]=address.split('.').map(Number);
  return a===10||a===192&&b===168||a===172&&b>=16&&b<=31||a===169&&b===254;
}

// Prefer a physical interface and the address that the host browser reached.
// Localhost URLs and VPN/virtual adapters often lead phones to a dead end.
export function homeAddresses(interfaces){
  if(!interfaces){
    try{interfaces=networkInterfaces();}catch{return [];}
  }
  const candidates=[];
  for(const [name,list] of Object.entries(interfaces)){
    const rank=/virtual|vEthernet|vmware|hyper-v|docker|wsl|vpn|tun\d|tap\d|bridge/i.test(name)?2:
      /wi-?fi|wireless|^wl|ethernet|^en\d/i.test(name)?0:1;
    for(const nic of list||[])if(!nic.internal&&privateIP(nic.address))candidates.push({ip:nic.address,rank});
  }
  return [...new Set(candidates.sort((a,b)=>a.rank-b.rank).map(x=>x.ip))];
}
export function roomLinks(ips,local,port,code){
  const list=[...new Set([local,...ips].filter(privateIP))].slice(0,8);
  return list.map(ip=>{
    const base='http://'+ip+':'+port+'/',url=base+'#multiplayer/'+code;
    const symbol=qr(0,'M');
    symbol.addData(url);
    symbol.make();
    return {base,url,image:symbol.createDataURL(4)};
  });
}

const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.md':'text/plain'};
const seat=()=>({token:randomBytes(24).toString('hex'),stream:null});
const send=(player,event)=>player.stream?.write('data: '+JSON.stringify(event)+'\n\n');

export function localHost(folder,{addresses=homeAddresses}={}){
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
      // Room traffic only. These links and the room API never use a public address.
      const remote=req.socket.remoteAddress?.replace(/^::ffff:/,'');
      if(remote!=='127.0.0.1'&&remote!=='::1'&&!privateIP(remote))return error(403);
      if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return error(403);
      const events=path==='/_duel/events';
      let body;
      if(events){
        if(req.method!=='GET')return error(405);
        body=Object.fromEntries(url.searchParams);
      }else{
        if(req.method!=='POST'||req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')return error(400);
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
        const links=path==='/_duel/create'?roomLinks(addresses(),req.socket.localAddress,req.socket.localPort,code):[];
        return json({code,token:player.token,links});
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
  const folder=fileURLToPath(new URL(bundled?'./dist/':'../dist/',import.meta.url));
  const port=Number(process.env.PORT||4173);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be between 1 and 65535.');
  await readFile(resolve(folder,'index.html'));
  const server=localHost(folder);
  server.on('error',err=>{
    console.error(err.code==='EADDRINUSE'?'Port '+port+' is busy. Close the previous launcher, then try again.':err.message);
    process.exitCode=1;
  });
  server.listen(port,'0.0.0.0',()=>{
    const url='http://127.0.0.1:'+port+'/#multiplayer',ips=homeAddresses();
    console.log('Duel Atlas is running. Keep this window open. Press Ctrl+C to stop.');
    console.log('On this PC open '+url+' and choose Host duel.');
    console.log('On the other device scan the room QR code, or open a Wi-Fi address below.');
    for(const ip of ips)console.log('http://'+ip+':'+port+'/#multiplayer');
    if(!ips.length)console.warn('No private home address detected. Connect to home Wi-Fi and restart.');
    console.log('Use trusted private Wi-Fi only. No port forwarding is needed.');
    if(process.platform==='win32'&&process.argv.includes('--open')){
      execFile('cmd.exe',['/d','/c','start','',url],error=>{
        if(error)console.warn('Open the PC link above in your browser.');
      });
    }
  });
}
