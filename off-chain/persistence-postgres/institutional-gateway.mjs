import {createHash,createPublicKey,verify} from 'node:crypto';
import {createReader} from './reader.mjs';
import {createWriter} from './writer.mjs';
import {AuthorityDenied} from './authority-transaction.mjs';
import {ComputeUnavailable} from './compute-executor.mjs';
import {CommitOutcomeUnknown} from './writer-connection.mjs';

// Perfil JWS compacto interno v1. No es un cliente OIDC genérico, no emite tokens.
// El operador configura un emisor confiable y su clave pública Ed25519 fuera del repo.
const header=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url');
const ascii=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[^\x21-\x7e]/.test(x);
const uuid=x=>typeof x==='string'&&x.length===36&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const shape=(x,keys)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const segment=x=>{if(!ascii(x,4096)||/[^A-Za-z0-9_-]/.test(x))throw new AuthorityDenied();const b=Buffer.from(x,'base64url');if(b.toString('base64url')!==x)throw new AuthorityDenied();return b;};
export function institutionalPrincipal(issuer,subject){
  if(!ascii(issuer,256)||!ascii(subject,256))throw new AuthorityDenied();
  return 'iss-v1:'+createHash('sha256').update(JSON.stringify([issuer,subject])).digest('hex');
}
export function createIdentityVerifier({issuer,audience,publicKey}){
  if(!ascii(issuer,256)||!ascii(audience,128))throw new Error('identity_configuration');
  // No aceptar secretos privados como configuración del verificador.
  const key=publicKey?.type==='public'?publicKey:typeof publicKey==='string'&&publicKey.startsWith('-----BEGIN PUBLIC KEY-----')?createPublicKey(publicKey):null;
  if(key?.asymmetricKeyType!=='ed25519')throw new Error('identity_configuration');
  return assertion=>{
    try{
      if(typeof assertion!=='string'||assertion.length>4096)throw new AuthorityDenied();
      const parts=assertion.split('.');if(parts.length!==3||parts[0]!==header)throw new AuthorityDenied();
      const payload=segment(parts[1]),signature=segment(parts[2]);
      if(signature.length!==64||!verify(null,Buffer.from(parts[0]+'.'+parts[1]),key,signature))throw new AuthorityDenied();
      const p=JSON.parse(payload.toString('utf8'));
      if(!shape(p,['iss','sub','aud','iat','exp'])||p.iss!==issuer||p.aud!==audience||!ascii(p.sub,256)||!Number.isSafeInteger(p.iat)||!Number.isSafeInteger(p.exp))throw new AuthorityDenied();
      // Exige representación canónica exacta: sin claves duplicadas, valores ambiguos ni claims extra.
      if(!payload.equals(Buffer.from(JSON.stringify({iss:p.iss,sub:p.sub,aud:p.aud,iat:p.iat,exp:p.exp}))))throw new AuthorityDenied();
      const now=Math.floor(Date.now()/1000);
      if(p.iat<0||p.iat>now||p.exp<=now||p.exp<=p.iat||p.exp-p.iat>300)throw new AuthorityDenied();
      return institutionalPrincipal(issuer,p.sub);
    }catch{throw new AuthorityDenied();}
  };
}
export class InstitutionalRequestFailed extends Error{constructor(){super('institutional_request_failed');this.name='InstitutionalRequestFailed';}}
// Entrada confiable para futura capa HTTP. Una aserción por invocación, nunca un contexto
// reutilizable o un factory devuelto al cliente. El workspace es una solicitud, no un permiso.
export function createInstitutionalGateway({readerPool,writerPool,compute=null,...identity}){
  const authenticate=createIdentityVerifier(identity);
  const writes=new Set(['create','apply','fork','import','remove']);
  const queries=Object.freeze({example:0,prepareDraft:1,plan:2,revision:2,closing:2,compare:3});
  const lengths=Object.freeze({list:1,head:1,inspect:2,history:3,restore:2,restoreArchive:2,receipt:1});
  return Object.freeze({async execute(request){
    try{
      if(!shape(request,['assertion','workspace','action','args']))throw new AuthorityDenied();
      const actor=authenticate(request.assertion);
      const {workspace,action,args}=request;
      if(!uuid(workspace)||typeof action!=='string'||!Array.isArray(args))throw new AuthorityDenied();
      if(writes.has(action)){
        if(args.length!==1)throw new AuthorityDenied();
        return await createWriter(writerPool,workspace,actor,{compute})[action](args[0]);
      }
      if(Object.hasOwn(queries,action)){if(args.length!==queries[action])throw new AuthorityDenied();return await createReader(readerPool,workspace,actor,{compute}).query(action,args);}
      if(!Object.hasOwn(lengths,action)||args.length!==lengths[action])throw new AuthorityDenied();
      return await createReader(readerPool,workspace,actor,{compute})[action](...args);
    }catch(error){
      if(error instanceof AuthorityDenied)throw new AuthorityDenied();
      if(error instanceof CommitOutcomeUnknown)throw new CommitOutcomeUnknown();
      if(error instanceof ComputeUnavailable)throw new ComputeUnavailable('compute_unavailable');
      // No publicar SQL, constraint names, tokens, payloads ni stack del repositorio.
      throw new InstitutionalRequestFailed();
    }
  }});
}
