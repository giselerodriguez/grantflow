// Perfil RP confidencial OIDC Code + PKCE S256. El IdP emite las credenciales.
// No acepta tokens del navegador, discovery dinámico por solicitud ni algoritmos negociados.
import {createHash,createPublicKey,randomBytes,verify} from 'node:crypto';
const b64=b=>Buffer.from(b).toString('base64url');
export const randomToken=()=>b64(randomBytes(32));
const digest=x=>createHash('sha256').update(x).digest();
const invalid=()=>{throw new Error('oidc_invalid');};
const check=x=>{if(!x)invalid();};
const printable=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&/^[\x21-\x7e]+$/.test(s);
const segment=(s,max)=>{check(typeof s==='string'&&s.length<=max&&/^[A-Za-z0-9_-]+$/.test(s));const b=Buffer.from(s,'base64url');check(b64(b)===s);return b;};
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const integer=Number.isSafeInteger;
const loopback=u=>u.protocol==='http:'&&u.hostname==='127.0.0.1';
export function safeURL(value,{local=false}={}){
 const u=new URL(value);check(!u.username&&!u.password&&!u.hash&&!u.search&&(u.protocol==='https:'||(local&&loopback(u))));return u;
}
async function jsonFetch(fetcher,url,options={}){
 const r=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(5000),headers:{Accept:'application/json',...options.headers}});
 if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??'')){await r.body?.cancel();invalid();}
 const reader=r.body?.getReader();check(reader);let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;check(n<=256*1024);chunks.push(Buffer.from(value));}return parse(Buffer.concat(chunks,n));}
 finally{await reader.cancel().catch(()=>{});}
}
function idClaims(token,jwks,{issuer,clientId,nonce,code,accessToken,now}){
 check(typeof token==='string'&&token.length<=32768);const p=token.split('.');check(p.length===3);
 const h=parse(segment(p[0],2048)),claims=parse(segment(p[1],24576)),signature=segment(p[2],2048);
 check(object(h)&&object(claims)&&h.alg==='RS256'&&printable(h.kid,256)&&!['crit','jku','jwk','x5u','x5c','b64'].some(k=>Object.hasOwn(h,k)));
 check(object(jwks)&&Array.isArray(jwks.keys)&&jwks.keys.length<=64);
 const matches=jwks.keys.filter(k=>object(k)&&k.kid===h.kid);check(matches.length===1);
 const k=matches[0];check(k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig')&&(!k.key_ops||Array.isArray(k.key_ops)&&k.key_ops.includes('verify'))&&typeof k.n==='string'&&k.n.length<=1024&&typeof k.e==='string'&&k.e.length<=16&&!Object.hasOwn(k,'d'));
 const key=createPublicKey({key:{kty:'RSA',n:k.n,e:k.e},format:'jwk'});check(key.asymmetricKeyType==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048&&key.asymmetricKeyDetails.modulusLength<=4096);
 check(verify('RSA-SHA256',Buffer.from(p[0]+'.'+p[1]),key,signature));
 const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud];
 check(claims.iss===issuer&&printable(claims.sub,256)&&aud.length===1&&aud[0]===clientId&&(!Object.hasOwn(claims,'azp')||claims.azp===clientId)&&claims.nonce===nonce);
 check(integer(claims.iat)&&integer(claims.exp)&&claims.iat>=now-300&&claims.iat<=now+30&&claims.exp>now&&claims.exp>claims.iat&&(!Object.hasOwn(claims,'nbf')||integer(claims.nbf)&&claims.nbf<=now));
 for(const [field,value] of [['at_hash',accessToken],['c_hash',code]])if(Object.hasOwn(claims,field))check(printable(value,65536)&&claims[field]===b64(digest(value).subarray(0,16)));
 return {subject:claims.sub,expires:claims.exp};
}
export async function createOIDC({issuer,clientId,clientSecret,redirectURI,local=false,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 const root=safeURL(issuer,{local});check(root.href.replace(/\/$/,'')===issuer&&issuer.length<=256&&printable(clientId,128)&&printable(clientSecret,512));safeURL(redirectURI,{local});
 const m=await jsonFetch(fetcher,issuer+'/.well-known/openid-configuration');
 check(object(m)&&m.issuer===issuer&&m.response_types_supported?.includes('code')&&m.code_challenge_methods_supported?.includes('S256')&&m.id_token_signing_alg_values_supported?.includes('RS256')&&m.token_endpoint_auth_methods_supported?.includes('client_secret_basic'));
 const endpoint=k=>{const u=safeURL(m[k],{local});check(u.origin===root.origin);return u.href;};
 const authorization=endpoint('authorization_endpoint'),token=endpoint('token_endpoint'),jwks=endpoint('jwks_uri');
 return Object.freeze({issuer,begin(){const state=randomToken(),nonce=randomToken(),verifier=randomToken(),url=new URL(authorization);url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirectURI,response_type:'code',scope:'openid',state,nonce,code_challenge:b64(digest(verifier)),code_challenge_method:'S256'});return {state,nonce,verifier,url:url.href};},async finish({code,nonce,verifier,returnedIssuer}){
   check(printable(code,4096)&&printable(nonce,128)&&printable(verifier,128)&&(returnedIssuer===null?m.authorization_response_iss_parameter_supported!==true:returnedIssuer===issuer));
   const esc=x=>new URLSearchParams({x}).toString().slice(2);
   const tokens=await jsonFetch(fetcher,token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Authorization:'Basic '+Buffer.from(esc(clientId)+':'+esc(clientSecret)).toString('base64')},body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:redirectURI,code_verifier:verifier})});
   check(object(tokens)&&typeof tokens.id_token==='string');
   // Se recuperan claves sólo en login, con tamaño/tiempo acotados. Rotación en el próximo login.
   const keys=await jsonFetch(fetcher,jwks);return idClaims(tokens.id_token,keys,{issuer,clientId,nonce,code,accessToken:tokens.access_token,now:clock()});
 }});
}
