// F4D2: lector de spans de CBOR restringido al perfil Conway de GrantFlow.
// No reserializa datums/redeemers para medirlos o verificar su hash.
import assert from 'node:assert/strict';
const MAX=2**20;
export function cborSpans(hex){
 assert.ok(typeof hex==='string'&&hex.length<=2*MAX&&hex.length%2===0&&hex.length>0&&!/[^0-9a-f]/.test(hex),'CBOR inválido');
 const bytes=Buffer.from(hex,'hex');let p=0,nodes=0;
 const take=n=>{assert.ok(Number.isSafeInteger(n)&&n>=0&&p+n<=bytes.length,'CBOR truncado');const start=p;p+=n;return bytes.subarray(start,p);};
 function scan(depth=0){
  assert.ok(depth<=64&&++nodes<=100000,'CBOR fuera de límites');
  const start=p,h=take(1)[0],major=h>>5,ai=h&31;let arg;
  if(ai<24)arg=BigInt(ai);else if(ai<=27){arg=0n;for(const x of take(1<<(ai-24)))arg=arg*256n+BigInt(x);}else if(ai===31)arg=null;else throw Error('CBOR reservado');
  const children=[];let payload;
  if(major===0||major===1)assert.ok(arg!==null,'Entero indefinido');
  else if(major===2||major===3){assert.ok(arg!==null&&arg<=BigInt(MAX),'Cadena fuera de perfil');payload=take(Number(arg));}
  else if(major===4||major===5){
   if(arg===null){while(p<bytes.length&&bytes[p]!==255){children.push(scan(depth+1));if(major===5)children.push(scan(depth+1));}assert.equal(take(1)[0],255);}
   else{assert.ok(arg<=100000n,'Contenedor excesivo');for(let i=0;i<Number(arg)*(major===5?2:1);i++)children.push(scan(depth+1));}
  }else if(major===6){assert.ok(arg!==null);children.push(scan(depth+1));}
  else assert.ok(major===7&&[20,21,22].includes(ai),'Simple CBOR no previsto');
  return {major,arg,start,end:p,children,payload,raw:bytes.subarray(start,p)};
 }
 const top=scan();assert.equal(p,bytes.length,'CBOR sobrante');return top;
}
function intMap(n){assert.equal(n.major,5,'Mapa requerido');const m=new Map();for(let i=0;i<n.children.length;i+=2){const k=n.children[i];assert.equal(k.major,0);assert.ok(!m.has(k.arg),'Campo duplicado');m.set(k.arg,n.children[i+1]);}return m;}
const coin=n=>{assert.equal(n.major,0,'Coin no entero');assert.ok(n.arg>0n);return n.arg;};
function outputMetrics(o,cpb){
 let v;if(o.major===5){const m=intMap(o);assert.ok(m.has(0n)&&m.has(1n)&&[...m.keys()].every(k=>[0n,1n,2n].includes(k)),'Salida fuera de perfil');v=m.get(1n);}else{assert.equal(o.major,4);assert.equal(o.children.length,2);v=o.children[1];}
 const c=v.major===4?(assert.equal(v.children.length,2),coin(v.children[0])):coin(v);
 return {coin:c,minCoin:BigInt(o.raw.length+160)*cpb,valueBytes:v.raw.length};
}
function head(major,n){assert.ok(typeof n==='bigint'&&n>=0n&&n<=0xffffffffffffffffn);if(n<24n)return Buffer.from([major*32+Number(n)]);const width=n<=255n?1:n<=65535n?2:n<=0xffffffffn?4:8;const b=Buffer.alloc(width+1);b[0]=major*32+24+Math.log2(width);for(let i=width;i>0;i--){b[i]=Number(n&255n);n>>=8n;}return b;}
export function v3LanguageView(costs){
 assert.ok(Array.isArray(costs)&&costs.length>=251&&costs.length<=1024,'Cost model V3 posicional requerido');
 const ints=costs.map(n=>{assert.ok(typeof n==='bigint'||Number.isSafeInteger(n),'Cost model no entero');n=BigInt(n);assert.ok(n>=-(2n**63n)&&n<2n**63n);return n>=0n?head(0,n):head(1,-1n-n);});
 return Buffer.concat([Buffer.from('a102','hex'),head(4,BigInt(ints.length)),...ints]);
}
export function measureDualCbor(cborHex,cpb,costs,blake){
 assert.ok(typeof cpb==='bigint'&&cpb>0n);
 const tx=cborSpans(cborHex);assert.equal(tx.raw[0],0x84);assert.equal(tx.children.length,4);
 const [body,witness,valid,aux]=tx.children;assert.equal(valid.raw.toString('hex'),'f5');assert.equal(aux.raw.toString('hex'),'f6');
 const b=intMap(body),w=intMap(witness);assert.equal(witness.raw[0],0xa1,'Testigos fuera de forma canónica');assert.equal(w.size,1);assert.ok(w.has(5n));assert.equal(w.get(5n).major,5);
 const integrity=b.get(11n);assert.equal(integrity?.major,2);assert.equal(integrity.payload.length,32);
 const scriptDataHash=blake(Buffer.concat([w.get(5n).raw,v3LanguageView(costs)]));assert.equal(scriptDataHash,integrity.payload.toString('hex'),'Script data hash no corresponde al CBOR y cost model V3');
 const outs=b.get(1n);assert.equal(outs?.major,4);
 return {bodyHash:blake(body.raw),scriptDataHash,outputs:outs.children.map(o=>outputMetrics(o,cpb)),collateralReturn:b.has(16n)?outputMetrics(b.get(16n),cpb):null};
}
export function ledgerScriptBytes(code){const n=cborSpans(code);assert.equal(n.major,2);assert.ok(n.payload.length>0);return BigInt(n.payload.length);}
