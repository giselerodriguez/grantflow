// Borradores no enviados, explícitos y limitados a la pestaña. No son recibos.
import type {DraftField} from './draft-form.ts';
import type {Obj} from './contracts.ts';
const TTL=60*60*1000, MAX=1024*1024;
export type DraftStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
function shape(fields:DraftField[],value:unknown):Obj{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Borrador incompatible.');
 const o=value as Obj;if(Object.keys(o).length!==fields.length)throw Error('Borrador incompatible.');
 return Object.fromEntries(fields.map(f=>{if(!Object.hasOwn(o,f.key))throw Error('Borrador incompleto.');const v=o[f.key];
  if(f.kind==='group')return [f.key,shape(f.fields,v)];
  if(f.kind==='rows'||f.kind==='ids'){if(!Array.isArray(v)||v.length>f.max)throw Error('Borrador fuera de límite.');return [f.key,f.kind==='rows'?v.map(x=>shape(f.fields,x)):v.map(scalar)];}
  return [f.key,scalar(v)];}));
}
function scalar(v:unknown){if(typeof v!=='string'||v.length>256)throw Error('Campo de borrador incompatible.');return v;}
export function draftKey(principal:string,w:string,p:string,kind:'opening'|'terms',revision:string){return 'gf-financial-draft/v1/'+JSON.stringify([principal,w,p,kind,revision]);}
export function draftStore(storage:DraftStorage,key:string,fields:DraftField[],clock=Date.now){return {
 save(d:Obj){const text=JSON.stringify({expires:clock()+TTL,data:shape(fields,d)});if(new TextEncoder().encode(text).length>MAX)throw Error('Borrador demasiado extenso para guardar en esta pestaña.');storage.setItem(key,text);},
 restore():Obj|null{const text=storage.getItem(key);if(text===null)return null;try{if(new TextEncoder().encode(text).length>MAX)throw Error();const x=JSON.parse(text);if(!Number.isSafeInteger(x.expires)||x.expires<=clock()||x.expires>clock()+TTL)throw Error();return shape(fields,x.data);}catch{storage.removeItem(key);return null;}},
 clear(){storage.removeItem(key);}
};}
