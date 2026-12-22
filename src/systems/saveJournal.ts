import {createStore,delMany,keys,setMany} from "idb-keyval";

export const journalPrefix="ds.save.chunk.";
export const journalEpoch=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
export type SaveChunk=readonly [string,"cars"|"people"|"restingPacked",readonly unknown[]];
export type JournalHead={rev:number;epoch?:string;core:string};
const keyOf=(epoch:string,kind:string,cell:string)=>journalPrefix+epoch+":"+kind+":"+cell;

export function commitJournal(slot:string,head:JournalHead,changes:readonly SaveChunk[]){
  const writes:[IDBValidKey,unknown][]=[];
  for(const [cell,type,data] of changes)writes.push([keyOf(head.epoch!,type,cell),data]);
  writes.push([slot,head]);
  return setMany(writes);
}
const store=createStore("keyval-store","keyval");
/** The head and all of its selected buckets are read in one transaction. */
export function loadJournal(slot:string,newerThan=-1){
  return store("readonly",bucket=>new Promise<{rev:number;epoch?:string;raw:any}|undefined>((resolve,reject)=>{
    const req=bucket.get(slot);
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const value:JournalHead|string|undefined=req.result;
      if(!value){resolve(undefined);return;}
      try{
        const head=typeof value==="string"?undefined:value;
        const raw=JSON.parse(head?head.core:value as string);
        const rev=head?.rev??(Number.isSafeInteger(raw.savedRevision)?raw.savedRevision:0);
        if(rev<=newerThan){resolve(undefined);return;}
        if(!head?.epoch){resolve({rev,raw});return;}
        const prefix=journalPrefix+head.epoch+":";
        const cursor=bucket.openCursor(IDBKeyRange.bound(prefix,prefix+"\uffff"));
        cursor.onerror=()=>reject(cursor.error);
        cursor.onsuccess=()=>{
          const row=cursor.result;
          if(!row){resolve({rev,epoch:head.epoch,raw});return;}
          try{
            const type=String(row.key).slice(prefix.length).split(":",1)[0];
            if((type==="cars"||type==="people"||type==="restingPacked")&&Array.isArray(row.value))
              for(const entity of row.value)raw[type].push(entity);
            row.continue();
          }catch(e){reject(e);}
        };
      }catch(e){reject(e);}
    };
  }));
}

export async function removeJournalChunks(epoch:string){
  const prefix=journalPrefix+epoch+":";
  const old=(await keys()).filter(k=>typeof k==="string"&&k.startsWith(prefix));
  if(old.length)await delMany(old);
}
