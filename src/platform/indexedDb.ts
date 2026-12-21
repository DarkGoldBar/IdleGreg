import type {SaveDocument,StoredRecord} from '../contracts/session.ts'
const NAME='idlegreg'
export type BackupPolicy='rotate'|'keep'|'clear'
const promise=<T>(r:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
const done=(tx:IDBTransaction)=>new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error??Error('transaction aborted'))})
export async function openDb(){const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('records'))db.createObjectStore('records',{keyPath:'slot'});if(!db.objectStoreNames.contains('writers'))db.createObjectStore('writers',{keyPath:'slot'})};return promise(r)}
export class Records{
 constructor(public db:IDBDatabase,readonly slot='main'){}
 async read():Promise<StoredRecord|null>{return (await promise(this.db.transaction('records').objectStore('records').get(this.slot)))??null}
 async claim(owner:string){const tx=this.db.transaction('writers','readwrite'),end=done(tx),s=tx.objectStore('writers');const old=await promise(s.get(this.slot));const epoch=(old?.epoch??0)+1;s.put({slot:this.slot,owner,epoch});await end;return epoch}
 async write(owner:string,epoch:number,generation:number,document:SaveDocument,settledAtMs:number,backupPolicy:BackupPolicy='rotate'){
  const tx=this.db.transaction(['records','writers'],'readwrite'),end=done(tx),s=tx.objectStore('records'),w=tx.objectStore('writers');const [record,token]=await Promise.all([promise(s.get(this.slot)),promise(w.get(this.slot))])
  if(token?.owner!==owner||token.epoch!==epoch||(record?.generation??0)!==generation){await end;throw Error('SAVE_CONFLICT')}
  const next:StoredRecord={slot:this.slot,generation:generation+1,settledAtMs,current:document,backup:backupPolicy==='clear'?null:backupPolicy==='keep'?record?.backup??null:record?.current??null};s.put(next);await end;return next
 }
}
