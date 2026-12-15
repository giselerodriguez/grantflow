// No tokens. One pending command per authenticated principal/workspace, atomically reserved.
export type Pending = {scope:string; key:string; action:string; digest:string; body:string; archiveDigest:string|null};
export type Journal = {get(scope:string):Promise<Pending|null>; reserve(value:Pending):Promise<void>; clear(scope:string,key:string):Promise<void>};
export function indexedJournal():Journal {
  const open = () => new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open('grantflow-institutional-v1',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('pending',{keyPath:'scope'});
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('No se pudo abrir el registro local de recuperación.'));
    r.onblocked=()=>reject(Error('Registro local ocupado por otra pestaña.'));
  });
  async function tx<T>(mode:IDBTransactionMode,work:(s:IDBObjectStore,done:(v:T)=>void)=>void):Promise<T>{
    const db=await open();try{return await new Promise<T>((resolve,reject)=>{
      const t=db.transaction('pending',mode),s=t.objectStore('pending');let value:T;
      t.oncomplete=()=>resolve(value);t.onabort=t.onerror=()=>reject(Error('Registro de recuperación ocupado, lleno o no disponible. No se envió una nueva escritura.'));
      try{work(s,v=>{value=v;});}catch(e){t.abort();reject(e);}
    });}finally{db.close();}
  }
  return {
    get:scope=>tx<Pending|null>('readonly',(s,done)=>{const r=s.get(scope);r.onsuccess=()=>done(r.result??null);}),
    reserve:value=>tx<void>('readwrite',(s,done)=>{const r=s.count();r.onsuccess=()=>{if(r.result>=4){s.transaction.abort();return;}s.add(value);done();};}),
    clear:(scope,key)=>tx<void>('readwrite',(s,done)=>{const r=s.get(scope);r.onsuccess=()=>{if(r.result?.key===key)s.delete(scope);done();};}),
  };
}
