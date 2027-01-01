import {inspectDuelSaves,validDuelEntry} from './saves.js';
import {readRecoveries,exportDuelRecovery} from './recovery.js';

const manual=id=>'save:'+id;
const auto=id=>'auto:'+id;
const sorted=(rows,prefix)=>[...rows].filter(([key,value])=>key.startsWith(prefix)&&validDuelEntry(value)).map(([,value])=>value).sort((a,b)=>b.savedAt-a.savedAt);

// Keep the original v1 localStorage data intact as a rollback copy. The
// migration marker and all converted entries commit in the same transaction.
export async function openDuelStore(legacy,dbFactory=globalThis.indexedDB){
  const db=await new Promise((resolve,reject)=>{
    const request=dbFactory.open('duel-atlas.duels',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('entries');
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Close other tabs to upgrade saved duels.'));
    request.onsuccess=()=>resolve(request.result);
  });
  db.onversionchange=()=>db.close();
  let rows=new Map();
  function transaction(edit){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('entries',edit?'readwrite':'readonly'),store=tx.objectStore('entries');
      const values=store.getAll(),keys=store.getAllKeys();
      let next,reason;
      keys.onsuccess=()=>{
        next=new Map(keys.result.map((k,i)=>[k,values.result[i]]));
        const put=(key,value)=>{store.put(value,key);next.set(key,value);};
        const remove=key=>{store.delete(key);next.delete(key);};
        try{edit?.(next,put,remove);}catch(error){reason=error;tx.abort();}
      };
      tx.oncomplete=()=>{rows=next;resolve();};
      tx.onabort=()=>reject(reason||tx.error||Error('Save was interrupted. The previous checkpoint is intact.'));
    });
  }
  await transaction((next,put)=>{
    if(next.get('schema')===1)return;
    const saves=inspectDuelSaves(legacy),recoveries=readRecoveries(legacy);
    if(saves.error||recoveries.error||saves.rejected.length||recoveries.rejected)put('quarantine',JSON.parse(exportDuelRecovery(legacy)));
    for(const entry of saves.saves)put(manual(entry.id),entry);
    for(const entry of recoveries.entries)put(auto(entry.id),entry);
    put('schema',1);
  });
  return {
    get saved(){return {saves:sorted(rows,'save:'),rejected:rows.has('quarantine')?[true]:[]};},
    get interrupted(){return {entries:sorted(rows,'auto:'),rejected:0};},
    refresh:()=>transaction(),
    close:()=>db.close(),
    save(entry,expected){
      return transaction((next,put)=>{
        const key=manual(entry.id);
        if(next.get(key)?.savedAt!==expected)throw Error('Another tab changed this save. Reopen Saved duels to review it.');
        if(!next.has(key)&&sorted(next,'save:').length>=5)throw Error('Five duels are already saved. Free a slot in Saved duels.');
        put(key,entry);
      });
    },
    checkpoint(entry,replaces){
      return transaction((next,put,remove)=>{
        put(auto(entry.id),entry);
        if(replaces&&replaces!==entry.id)remove(auto(replaces));
        for(const old of sorted(next,'auto:').slice(12))remove(auto(old.id));
      });
    },
    // Session IDs are fresh UUIDs. Queue this after any pending write for
    // our own session, even when the last checkpoint has yet to commit.
    discard(id){return transaction((next,put,remove)=>remove(auto(id)));},
    delete(id,recovery){
      const key=recovery?auto(id):manual(id),expected=rows.get(key)?.savedAt;
      return transaction((next,put,remove)=>{
        if(next.get(key)?.savedAt!==expected)throw Error('Another tab changed this duel. Refresh the list first.');
        remove(key);
      });
    },
    import(entries){
      return transaction((next,put)=>{
        if(sorted(next,'save:').length+entries.filter(e=>!e.recovery).length>5||
           sorted(next,'auto:').length+entries.filter(e=>e.recovery).length>12)
          throw Error('Free more save slots before importing. No duels were changed.');
        for(const {entry,recovery} of entries){
          const key=(recovery?auto:manual)(entry.id);
          if(next.has(key))throw Error('Duplicate save identifier. Reopen the backup.');
          put(key,entry);
        }
      });
    },
    export(){
      return JSON.stringify({version:2,savedDuels:this.saved.saves,interruptedDuels:this.interrupted.entries,quarantine:rows.get('quarantine')});
    }
  };
}
