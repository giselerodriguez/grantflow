// CORE-07A: servidor local de laboratorio. No cargar .env, wallets ni adaptadores.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {prepareProjectDraft} from '../application/project-draft.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import * as lab from '../application/scenario-lab.mjs';
import {exampleGenesis} from './example.mjs';
const files=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']],['/archive-verification.mjs',['archive-verification.mjs','text/javascript; charset=utf-8']]].map(([route,[file,type]])=>[route,{type,bytes:readFileSync(new URL(file,import.meta.url))}]));
const MAX_BODY=34*1024*1024,MAX_SCENARIOS=16;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const bad=reason=>{throw new Error(reason);};
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const encode=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?{$bigint:v.toString()}:v);
// Solo datos JSON planos; el laboratorio vuelve a validar todos los contratos.
function decode(text){
  const raw=JSON.parse(text);let nodes=0;
  function walk(x,depth){
    if(++nodes>1_000_000||depth>48)bad('wire_complexity');
    if(x===null||typeof x==='string'||typeof x==='boolean')return x;
    if(typeof x==='number'){if(!Number.isSafeInteger(x)||Object.is(x,-0))bad('wire_number');return x;}
    if(Array.isArray(x))return x.map(v=>walk(v,depth+1));
    if(Object.hasOwn(x,'$bigint')){if(Object.keys(x).length!==1||typeof x.$bigint!=='string'||! /^(0|-?[1-9][0-9]*)$/.test(x.$bigint)||x.$bigint.length>310)bad('wire_integer');return BigInt(x.$bigint);}
    const out={};for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))bad('wire_key');out[k]=walk(v,depth+1);}return out;
  }return walk(raw,0);
}
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const requireShape=(o,keys)=>{if(!shape(o,keys))bad('request_shape');};
// La huella vincula el borrador validado, su metadata y la identidad del motor.
// No es una firma, autorización, token de sesión ni reserva de catálogo.
function draftDigest(draft,prepared){
  const canonical=x=>Array.isArray(x)?x.map(canonical):x!==null&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  return createHash('sha256').update(JSON.stringify(canonical({domain:'grantflow-local-draft-confirmation/v1',draft,identity:prepared.info.identity,root:prepared.info.root,head:prepared.info.head}))).digest('hex');
}
export function createLabServer({staticFiles=files,hostLabel='127.0.0.1'}={}){
  if(!['127.0.0.1','localhost'].includes(hostLabel))throw Error('lab_host');
  const scenarios=new Map();
  const get=k=>{if(!id(k)||!scenarios.has(k))bad('unknown_scenario');return scenarios.get(k).scenario;};
  const available=k=>{if(!id(k)||scenarios.has(k))bad('scenario_id');if(scenarios.size>=MAX_SCENARIOS)bad('catalog_limit');};
  const put=r=>{if(!r.scenario)return r;const {scenario,...result}=r;scenarios.set(r.info.id,{scenario,info:r.info});return result;};
  const current=(k,head)=>{const s=get(k);if(scenarios.get(k).info.head!==head)bad('stale_head');return s;};
  function dispatch(x){
    switch(x?.action){
      case 'list':requireShape(x,['action']);return {status:'Listed',scenarios:[...scenarios.values()].map(r=>r.info),identity:lab.SCENARIO_IDENTITY};
      case 'example':requireShape(x,['action']);return {status:'Example',genesis:exampleGenesis()};
      case 'create':requireShape(x,['action','metadata','genesis']);available(x.metadata?.id);return put(lab.createScenario(x.genesis,x.metadata));
      case 'prepareDraft':{
        requireShape(x,['action','draft']);const p=prepareProjectDraft(x.draft);
        if(p.status!=='PreparedGenesis')return p;
        return {status:p.status,scope:'LocalTemporary',draftDigest:draftDigest(x.draft,p),info:p.info,preview:p.preview,effectiveAuthorization:false};
      }
      case 'confirmDraft':{
        requireShape(x,['action','draft','expectedDigest']);
        if(typeof x.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(x.expectedDigest))bad('draft_digest');
        const p=prepareProjectDraft(x.draft);
        if(p.status!=='PreparedGenesis')bad('draft_invalid');
        if(draftDigest(x.draft,p)!==x.expectedDigest)bad('draft_changed');
        available(p.metadata.id);
        const r=lab.createScenario(p.genesis,p.metadata);
        if(r.status!=='Created')return r;
        if(r.info.root!==p.info.root||r.info.head!==p.info.head)bad('draft_identity_changed');
        return {...put(r),draftDigest:x.expectedDigest,scope:'LocalTemporary'};
      }
      case 'inspect':requireShape(x,['action','id']);return lab.inspectScenario(get(x.id));
      case 'fork':requireShape(x,['action','id','head','metadata']);available(x.metadata?.id);return put(lab.forkScenario(current(x.id,x.head),x.metadata));
      case 'plan':requireShape(x,['action','id','request']);return lab.prepareScenarioAllocation(get(x.id),x.request);
      case 'revision':requireShape(x,['action','id','command']);return lab.prepareScenarioRevision(get(x.id),x.command);
      case 'closing':requireShape(x,['action','id','command']);return lab.prepareScenarioClosing(get(x.id),x.command);
      case 'apply':requireShape(x,['action','id','head','operation']);return put(lab.appendScenarioOperation(current(x.id,x.head),x.operation));
      case 'compare':requireShape(x,['action','id','other','request']);return lab.compareScenarios(get(x.id),get(x.other),x.request);
      case 'export':requireShape(x,['action','id','head']);return lab.exportScenario(current(x.id,x.head));
      case 'import':{requireShape(x,['action','archive','expectedDigest']);if(scenarios.size>=MAX_SCENARIOS)bad('catalog_limit');const r=lab.importScenario(x.archive,x.expectedDigest===null?undefined:x.expectedDigest);if(r.status==='Restored'){available(r.info.id);return put(r);}return r;}
      case 'remove':requireShape(x,['action','id','head']);current(x.id,x.head);scenarios.delete(x.id);return {status:'Removed'};
      default:bad('unsupported_action');
    }
  }
  const server=createServer({requestTimeout:15000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(encode(data));};
    const host=`${hostLabel}:${server.address()?.port}`;
    if(req.headers.host!==host){json(403,reject('host'));return;}
    if(req.method==='GET'&&staticFiles.has(req.url)){const f=staticFiles.get(req.url);res.writeHead(200,{'Content-Type':f.type});res.end(f.bytes);return;}
    if(req.method!=='POST'||req.url!=='/api'){json(404,reject('route'));return;}
    if(req.headers.origin!==`http://${host}`||req.headers['content-type']!=='application/json'||req.headers['x-grantflow-local']!=='1'){json(403,reject('origin_or_content_type'));return;}
    let size=0;const chunks=[];
    try{
      if(Number(req.headers['content-length'])>MAX_BODY){json(413,reject('body_size'));req.resume();return;}
      for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY){json(413,reject('body_size'));req.destroy();return;}chunks.push(chunk);}
      const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
      const result=dispatch(decode(text));json(200,result);
    }catch(e){if(!res.headersSent)json(400,reject(e instanceof SyntaxError?'invalid_json':e.message));}
  });
  server.maxConnections=8;server.keepAliveTimeout=3000;return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.argv[2]??8787);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Puerto inválido');
  const server=createLabServer();server.listen(port,'127.0.0.1',()=>console.log(`GrantFlow · laboratorio hipotético: http://127.0.0.1:${port}`));
}
