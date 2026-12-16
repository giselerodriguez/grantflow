import {measure} from '../observability/financial-telemetry.mjs';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {institutionalPrincipal,createInstitutionalGateway} from '../persistence-postgres/institutional-gateway.mjs';
import {randomToken} from './oidc.mjs';
const keyOf=s=>createHash('sha256').update(s).digest('hex');
const token=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
export class HTTPError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
export function createSessions({oidc,clock=()=>Math.floor(Date.now()/1000),maxSessions=128,maxPending=64,maxLogins=4,bindPrincipal}){
 const pending=new Map(),sessions=new Map(),inflight=new Map();let active=0;
 const get=(map,id)=>{if(!token(id))return null;const k=keyOf(id),v=map.get(k);if(v&&v.expires<=clock()){map.delete(k);return null;}return v??null;};
 const remove=(map,id)=>{if(token(id))map.delete(keyOf(id));};
 const cancel=id=>{remove(pending,id);if(token(id)){const p=inflight.get(keyOf(id));if(p)p.cancelled=true;}};
 const sweep=map=>{for(const [k,v] of map)if(v.expires<=clock())map.delete(k);};
 return Object.freeze({begin(previous){sweep(pending);cancel(previous);if(pending.size>=maxPending)throw new HTTPError(503,'login_busy');const p=oidc.begin(),id=randomToken();pending.set(keyOf(id),{...p,expires:clock()+180});return {id,url:p.url};},async finish(id,state,code,returnedIssuer,oldSession,trace){
   const p=get(pending,id);remove(pending,id);if(!p||state!==p.state)throw new HTTPError(401,'login_invalid');
   if(active>=maxLogins)throw new HTTPError(503,'login_busy');active++;inflight.set(keyOf(id),p);
   try{const identity=await measure(trace,'oidc',()=>oidc.finish({code,nonce:p.nonce,verifier:p.verifier,returnedIssuer}));if(p.cancelled)throw new HTTPError(401,'login_invalid');const principal=institutionalPrincipal(oidc.issuer,identity.subject);const epoch=bindPrincipal?await bindPrincipal(principal,trace):null;if(p.cancelled)throw new HTTPError(401,'login_invalid');sweep(sessions);remove(sessions,oldSession);if(sessions.size>=maxSessions)throw new HTTPError(503,'session_capacity');const session=randomToken(),expires=Math.min(clock()+900,identity.expires);if(expires<=clock())throw new HTTPError(401,'login_invalid');sessions.set(keyOf(session),Object.freeze({subject:identity.subject,principal,expires,...(bindPrincipal?{epoch}:{})}));return session;}
   finally{inflight.delete(keyOf(id));active--;}
 },get:id=>get(sessions,id),logout:(id,pid)=>{remove(sessions,id);cancel(pid);}});
}
// Puente interno efímero: el ID Token OIDC nunca llega al gateway ni al browser.
export function createSessionGateway({issuer,readerPool,writerPool,compute}){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),audience='grantflow-institutional-http-v1';
 const gateway=createInstitutionalGateway({issuer,audience,publicKey,readerPool,writerPool,compute});
 const header=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url');
 return ({subject,expires},workspace,action,args)=>{
   const iat=Math.floor(Date.now()/1000);if(expires<=iat)throw new HTTPError(401,'session_expired');
   const payload=Buffer.from(JSON.stringify({iss:issuer,sub:subject,aud:audience,iat,exp:Math.min(iat+60,expires)})).toString('base64url');
   const data=header+'.'+payload,assertion=data+'.'+sign(null,Buffer.from(data),privateKey).toString('base64url');
   return gateway.execute({assertion,workspace,action,args});
 };
}
