import {digest} from './verify.js';
import {rulesHash,runtimeHash} from '../../vendor/ocgcore/verified.js';
let pending;
const root=new URL('../../',import.meta.url);
export async function loadNativeRules({fetchImpl=fetch, wasmBinary}={}){
  async function verified(path,expected,provided){
    try{
      let bytes=provided;
      if(!bytes){
        const response=await fetchImpl(new URL(path,root));
        if(!response.ok)throw Error('Missing file');
        bytes=new Uint8Array(await response.arrayBuffer());
      }
      if(await digest(bytes)!==expected)throw Error('SHA-256 mismatch');
      return bytes;
    }catch(cause){throw Error('Cannot verify '+path+'. Reconnect and repair the offline pack in Settings.',{cause});}
  }
  const json=async(path,expected)=>JSON.parse(new TextDecoder().decode(await verified(path,expected)));
  const manifest=await json('assets/rules/manifest.json',rulesHash);
  const runtime=await json('vendor/ocgcore/runtime.json',runtimeHash);
  const scripts={},data={};
  const fingerprint=JSON.stringify({adapter:2,rulesHash,runtimeHash});
  const legacy=JSON.stringify({database:manifest.databaseRevision,scripts:manifest.scriptsRevision,files:manifest.files,runtime});
  const compatibleFingerprints=[legacy,...(manifest.compatibleFingerprints||[]).filter(value=>{
    try{return JSON.stringify(JSON.parse(value).runtime)===JSON.stringify(runtime);}catch{return false;}
  })];
  await Promise.all([
    ...manifest.files.map(async file=>Object.assign(file.path.startsWith('scripts-')?scripts:data,await json('assets/rules/'+file.path,file.sha256))),
    ...Object.entries(runtime).map(async([path,hash])=>{
      const wasm=path==='lib/ocgcore.sync.wasm';
      const bytes=await verified('vendor/ocgcore/'+path,hash,wasm?wasmBinary:null);
      if(wasm)wasmBinary=bytes;
    })
  ]);
  const module=await import('../../vendor/ocgcore/dist/index.js');
  const lib=await module.default({sync:true,wasmBinary,locateFile:name=>new URL('../../vendor/ocgcore/lib/'+name,import.meta.url).href});
  const records=new Map(Object.entries(data).map(([code,row])=>{
    let packed=BigInt(row[1]);const setcodes=[];while(packed){setcodes.push(Number(packed&65535n));packed>>=16n;}
    return [Number(code),{code:Number(code),alias:row[0],setcodes,type:row[2],attack:row[3],defense:row[4],level:row[5]&255,lscale:(row[5]>>>24)&255,rscale:(row[5]>>>16)&255,race:BigInt(row[6]),attribute:row[7],link_marker:row[2]&0x4000000?row[4]:0,name:row[8],descriptions:row[9]}];
  }));
  return {module,lib,scripts,records,manifest,fingerprint,compatibleFingerprints};
}
export const defaultNativeRules=()=>pending ||= loadNativeRules().catch(error=>{pending=null;throw error;});
