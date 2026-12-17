import {createHash,generateKeyPairSync,sign,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {createOIDC} from '../oidc.mjs';
import {createInstitutionalServer} from '../server.mjs';
import {encodeCanonical,decodeCanonical} from '../../persistence-postgres/codec.mjs';
const b64=x=>Buffer.from(x).toString('base64url');
export const clientId='grantflow-institutional',secret='test-only-'+randomUUID();
export async function freePort(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));return port;}
export async function provider({clock=()=>Math.floor(Date.now()/1000),demoSubject=null}={}){
 if(demoSubject!==null&&demoSubject!=='gf-ui')throw Error('demo_subject');let demoRedirect=null;
 let keys=generateKeyPairSync('rsa',{modulusLength:2048}),kid='test-key',claimsOverride={},headerOverride={},wrongSignature=false,tokenCalls=0,metadataOverride={},jwksOverride=null;
 const codes=new Map();const server=createServer(async(req,res)=>{
  try{const path=new URL(req.url,'http://localhost').pathname;let out;
   if(path==='/realm/auth'&&demoSubject&&demoRedirect){
    const u=new URL(req.url,issuer);if(req.method!=='GET'||u.searchParams.get('redirect_uri')!==demoRedirect)throw Error('demo_redirect');
    res.writeHead(303,{Location:authorize(u.href,demoSubject),'Cache-Control':'no-store'});return res.end();
   }else if(path==='/realm/.well-known/openid-configuration')out={issuer,authorization_endpoint:issuer+'/auth',token_endpoint:issuer+'/token',jwks_uri:issuer+'/jwks',response_types_supported:['code'],code_challenge_methods_supported:['S256'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_basic'],authorization_response_iss_parameter_supported:true,...metadataOverride};
   else if(path==='/realm/jwks')out=jwksOverride??{keys:[{...keys.publicKey.export({format:'jwk'}),kid,alg:'RS256',use:'sig'}]};
   else if(path==='/realm/token'){
    tokenCalls++;assert.equal(req.method,'POST');assert.equal(req.headers.authorization,'Basic '+Buffer.from(clientId+':'+secret).toString('base64'));
    const chunks=[];for await(const b of req)chunks.push(b);const p=new URLSearchParams(Buffer.concat(chunks).toString());const c=codes.get(p.get('code'));codes.delete(p.get('code'));assert.ok(c);assert.equal(p.get('grant_type'),'authorization_code');assert.equal(p.get('redirect_uri'),c.redirect);assert.equal(b64(createHash('sha256').update(p.get('code_verifier')).digest()),c.challenge);
    const access='test-access-token',t=clock(),claims={iss:issuer,sub:c.subject,aud:clientId,azp:clientId,nonce:c.nonce,iat:t,exp:t+(demoSubject===null?300:900),at_hash:b64(createHash('sha256').update(access).digest().subarray(0,16)),...claimsOverride};
    const data=b64(JSON.stringify({alg:'RS256',kid,typ:'JWT',...headerOverride}))+'.'+b64(JSON.stringify(claims));out={id_token:data+'.'+b64(wrongSignature?Buffer.alloc(256):sign('RSA-SHA256',Buffer.from(data),keys.privateKey)),access_token:access};
   }else{res.writeHead(404);return res.end();}
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(out));
  }catch{res.writeHead(400,{'Content-Type':'application/json'});res.end('{}');}
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));const issuer=`http://127.0.0.1:${server.address().port}/realm`;
 function authorize(location,subject='user-a'){
    const u=new URL(location);assert.equal(u.origin,new URL(issuer).origin);assert.equal(u.searchParams.get('client_id'),clientId);assert.equal(u.searchParams.get('response_type'),'code');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('scope'),'openid');const code=randomUUID();codes.set(code,{subject,challenge:u.searchParams.get('code_challenge'),nonce:u.searchParams.get('nonce'),redirect:u.searchParams.get('redirect_uri')});return `${u.searchParams.get('redirect_uri')}?${new URLSearchParams({code,state:u.searchParams.get('state'),iss:issuer})}`;}
 return {issuer,async adapter(origin){if(demoSubject){const u=new URL(origin);if(u.hostname!=='127.0.0.1'||u.protocol!=='http:'||u.origin!==origin)throw Error('demo_loopback');demoRedirect=origin+'/auth/callback';}return createOIDC({issuer,clientId,clientSecret:secret,redirectURI:origin+'/auth/callback',local:true,clock});},authorize,
    setClaims:x=>claimsOverride=x,setHeader:x=>headerOverride=x,setWrongSignature:x=>wrongSignature=x,setMetadata:x=>metadataOverride=x,setJWKS:x=>jwksOverride=x,rotate(){keys=generateKeyPairSync('rsa',{modulusLength:2048});kid='test-rotated';},calls:()=>tokenCalls,close:()=>new Promise(r=>server.close(r))};
}
export async function fixture(execute,{clock,limits,origin}={}){
 const p=await provider({clock});origin??=`http://127.0.0.1:${await freePort()}`;const oidc=await p.adapter(origin);const app=createInstitutionalServer({origin,oidc,execute,...(clock?{clock}:{}),...(limits?{limits}:{})});await app.listen();
 const request=(path,opts={})=>fetch(origin+path,{redirect:'manual',...opts});
 const cookies=r=>r.headers.getSetCookie().map(x=>x.split(';')[0]);
 async function login(subject='user-a',old=''){
   const start=await request('/auth/login',{headers:{Cookie:old}});assert.equal(start.status,303);const pending=cookies(start)[0],callback=p.authorize(start.headers.get('location'),subject);const r=await fetch(callback,{redirect:'manual',headers:{Cookie:[pending,old].filter(Boolean).join('; ')}});return {response:r,cookie:cookies(r).find(c=>c.startsWith('gf_institutional_session=')),pending,callback};
 }
 function api(cookie,workspace,action,args,opts={}){return request(`/api/institutional/v1/workspaces/${workspace}/${action}`,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',...opts.headers},body:opts.body??encodeCanonical(args),signal:opts.signal});}
 return {p,origin,app,request,login,api,close:async()=>{await app.close();await p.close();}};
}
export const read=async r=>decodeCanonical(Buffer.from(await r.arrayBuffer()));
