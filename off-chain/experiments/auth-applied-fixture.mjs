// GF-AUTH-TX: synthetic Conway CBOR, not a production transaction builder.
import assert from 'node:assert/strict';
import {cborSpans,v3LanguageView} from '../coordination/dual-cbor-metrics.mjs';
import {imap,arr,refs,refKey,compareRef,protectedOutput,ordinary,plutus,normal,natural,bytes,set} from '../coordination/dual-cbor-semantics.mjs';
export const con=(alternative,...fields)=>({alternative,fields});
const hex=s=>Buffer.from(s,'hex'),cat=(...b)=>Buffer.concat(b),str=b=>b.toString('hex');
function head(m,n){n=BigInt(n);assert.ok(n>=0n&&n<=0xffffffffffffffffn);if(n<24n)return Buffer.from([m*32+Number(n)]);const w=n<=255n?1:n<=65535n?2:n<=0xffffffffn?4:8;const b=Buffer.alloc(w+1);b[0]=m*32+24+Math.log2(w);for(let i=w;i>0;i--){b[i]=Number(n&255n);n>>=8n;}return b;}
const int=n=>BigInt(n)>=0n?head(0,n):head(1,-1n-BigInt(n));
const bs=b=>cat(head(2,b.length),b),array=items=>cat(head(4,items.length),...items),tag=(n,b)=>cat(head(6,n),b),map=entries=>cat(head(5,entries.length),...entries.flat());
const im=entries=>map(entries.map(([k,v])=>[int(k),v]));
const ref=r=>array([bs(hex(r.txHash)),int(r.outputIndex)]);
export function data(d){if(typeof d==='string')return bs(hex(d));if(typeof d==='bigint'||typeof d==='number')return int(d);assert.ok(d.alternative>=0&&d.alternative<=6);return tag(121+d.alternative,array(d.fields.map(data)));}
const b=v=>con(v?1:0),coin=10000000n,fee=4000000n,fund=100000000n;
export const owner='44'.repeat(28),funder='55'.repeat(28),sponsor='66'.repeat(28);
export const rootToken=str(Buffer.from('AUTH-ROOT')),capitalToken=str(Buffer.from('AUTH-CAPITAL'));
const rd=r=>con(0,r.txHash,BigInt(r.outputIndex));
const refAt=(hash,i)=>({txHash:hash,outputIndex:i});
const fixedRef=(id,i=0)=>refAt(id.toString(16).padStart(64,'0'),i);
export function root(p,h,issued=false,live=false,closed=false){return {address:'70'+h,coin,token:p+rootToken,datum:con(0,con(0,p,owner,b(issued),b(live),b(closed)))};}
export function capital(p,h){return {address:'70'+h,coin,token:p+capitalToken,datum:con(1,con(0,p,funder))};}
const plain=(k,c)=>({address:'60'+k,coin:c});
const state=(o,r)=>({...o,ref:r});
const refund=(p,r,k=funder)=>({...plain(k,coin),datum:con(0,p,rd(r))});
const funding=r=>state(plain(sponsor,fund),r),collateral=state(plain(sponsor,30000000n),fixedRef(9999));
const cmp=(a,b)=>compareRef(refKey(a.ref),refKey(b.ref));
const assetMap=(unit,n)=>map([[bs(hex(unit.slice(0,56))),map([[bs(hex(unit.slice(56))),int(n)]])]]);
export function outBytes(o){const val=o.token?array([int(o.coin),assetMap(o.token,1)]):int(o.coin);return im([[0,bs(hex(o.address))],[1,val],...(o.datum?[[2,array([int(1),tag(24,bs(data(o.datum)))])]]:[])]);}
function auditValue(inputs,outputs,mint){const v=new Map();const add=(k,n)=>v.set(k,(v.get(k)??0n)+n);for(const i of inputs){add('lovelace',i.coin);if(i.token)add(i.token,1n);}for(const o of outputs){add('lovelace',-o.coin);if(o.token)add(o.token,-1n);}if(mint)add(mint.unit,BigInt(mint.qty));add('lovelace',-fee);assert.ok([...v.values()].every(n=>n===0n),'value not conserved');}
// Every required script is supplied inline. No reference-script holder enters the context.
export function serializePlan(plan,scripts,env,blake){
 const inputs=[...plan.states,plan.funding].sort(cmp),referenceInputs=plan.references??[],signers=[...new Set(plan.signers)].sort();
 assert.equal(new Set([...inputs,...referenceInputs,collateral].map(x=>refKey(x.ref))).size,inputs.length+referenceInputs.length+1);
 const change=inputs.reduce((s,i)=>s+i.coin,0n)-plan.outputs.reduce((s,o)=>s+o.coin,0n)-fee;assert.ok(change>0n);
 const outputs=[...plan.outputs,plain(sponsor,change)];auditValue(inputs,outputs,plan.mint);
 const purposes=[];for(const s of plan.states){const i=inputs.findIndex(x=>refKey(x.ref)===refKey(s.ref));const script=scripts.find(x=>x.hash===s.address.slice(2));assert.ok(script);purposes.push({tag:0,index:i,script,redeemer:s.redeemer});}
 if(plan.mint){const script=scripts.find(x=>x.hash===plan.mint.unit.slice(0,56));assert.ok(script);purposes.push({tag:1,index:0,script,redeemer:plan.mint.redeemer});}
 purposes.sort((a,b)=>a.tag-b.tag||a.index-b.index);assert.ok(purposes.length>=1&&purposes.length<=3);
 const mem=5000000n,steps=3000000000n,params=env.parameters;
 assert.ok(mem*BigInt(purposes.length)<=BigInt(params.max_tx_ex_mem)&&steps*BigInt(purposes.length)<=BigInt(params.max_tx_ex_steps));
 const redeemers=map(purposes.map(p=>[array([int(p.tag),int(p.index)]),array([data(p.redeemer),array([int(mem),int(steps)])])]));
 const hash=blake(cat(redeemers,v3LanguageView(env.costModels[2])));
 const body=im([[0,tag(258,array(inputs.map(i=>ref(i.ref))))],[1,array(outputs.map(outBytes))],[2,int(fee)],[3,int(130000060)],[8,int(130000000)],...(plan.mint?[[9,assetMap(plan.mint.unit,plan.mint.qty)]]:[]),[11,bs(hex(hash))],[13,tag(258,array([ref(collateral.ref)]))],[14,tag(258,array(signers.map(k=>bs(hex(k)))))],...(referenceInputs.length?[[18,tag(258,array([...referenceInputs].sort(cmp).map(i=>ref(i.ref))))]]:[])]);
 const used=[...new Map(purposes.map(p=>[p.script.hash,p.script])).values()].sort((a,b)=>a.hash.localeCompare(b.hash));
 const witnesses=im([[5,redeemers],[7,tag(258,array(used.map(s=>bs(hex(s.payload)))))]]);
 const cbor=str(array([body,witnesses,Buffer.from([245]),Buffer.from([246])]));
 const t=cborSpans(cbor),bb=imap(t.children[0]),ww=imap(t.children[1]);
 refs(bb.get(0n),inputs.map(i=>i.ref));refs(bb.get(13n),[collateral.ref]);if(referenceInputs.length)refs(bb.get(18n),referenceInputs.map(i=>i.ref));else assert.ok(!bb.has(18n));
 assert.deepEqual(set(bb.get(14n)).map(bytes),signers);assert.equal(natural(bb.get(2n)),fee);assert.equal(bytes(bb.get(11n)),blake(cat(ww.get(5n).raw,v3LanguageView(env.costModels[2]))));
 assert.deepEqual(set(ww.get(7n)).map(bytes),used.map(s=>s.payload));
 const rs=ww.get(5n).children;assert.equal(rs.length,2*purposes.length);for(let j=0;j<purposes.length;j++){const p=purposes[j],k=arr(rs[2*j]),v=arr(rs[2*j+1]);assert.deepEqual(k.map(natural),[BigInt(p.tag),BigInt(p.index)]);assert.deepEqual(plutus(v[0]),normal(p.redeemer));assert.deepEqual(arr(v[1]).map(natural),[mem,steps]);}
 const os=arr(bb.get(1n));assert.equal(os.length,outputs.length);outputs.forEach((o,j)=>{if(o.datum)protectedOutput(os[j],{address:o.address,amount:[{unit:'lovelace',quantity:o.coin},...(o.token?[{unit:o.token,quantity:1n}]:[])],datum:{data:o.datum}});else ordinary(os[j],o.address,o.coin);assert.ok(o.coin>=BigInt(os[j].raw.length+160)*BigInt(params.coins_per_utxo_size),'min ADA');});
 // Canonical vkey-only upper bound. No signatures are constructed.
 const signedUpper=t.raw.length+6+101*signers.length;assert.ok(signedUpper<=Number(params.max_tx_size),'size limit');
 assert.ok(collateral.coin*100n>=fee*BigInt(params.collateral_percent));
 // Conservative declared-budget fee bound (ceil each price independently).
 const decimal=s=>{const m=/^(\d+)(?:\.(\d+))?$/.exec(String(s));assert.ok(m);return [BigInt(m[1]+(m[2]??'')),10n**BigInt((m[2]??'').length)];};
 const ceil=(n,d)=>(n+d-1n)/d;const [mn,md]=decimal(params.price_mem),[sn,sd]=decimal(params.price_step);
 const lower=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(signedUpper)+ceil(mem*BigInt(purposes.length)*mn,md)+ceil(steps*BigInt(purposes.length)*sn,sd);assert.ok(fee>=lower,'declared budget fee bound');
 const txHash=blake(body);return {cbor,txHash,outputs:outputs.map((o,i)=>state(o,refAt(txHash,i))),known:[...inputs,...referenceInputs,collateral],purposes,fee,signedUpper,inlineBytes:used.reduce((n,s)=>n+s.payload.length/2,0),referenceBytes:0,signers,declared:{mem,steps},minFeeDeclaredUpper:lower};
}
const spend=(s,redeemer)=>({...s,redeemer});
const mint=(p,t,qty,redeemer)=>({unit:p+t,qty,redeemer});
// These plans are rebuilt deterministically, with body-hash output references,
// not arbitrary hand-assigned references to already evaluated states.
export function makeTrace(p,h,seedIndex,id,serialize){const s=1000+id*100;const plans=[];const add=(name,plan)=>{const result=serialize(plan);plans.push({name,plan,result});return result.outputs;};
 const [r0]=add('genesis',{states:[],funding:funding(refAt('01'.repeat(32),seedIndex)),outputs:[root(p,h.root)],mint:mint(p,rootToken,1,con(0,owner)),signers:[owner,sponsor]});
 const [r1,c1]=add('issue',{states:[spend(r0,con(0,funder))],funding:funding(fixedRef(s+1)),outputs:[root(p,h.root,true,true),capital(p,h.capital)],mint:mint(p,capitalToken,1,con(1,rd(r0.ref),funder)),signers:[owner,funder,sponsor]});
 const [c2]=add('keep',{states:[spend(c1,con(4))],funding:funding(fixedRef(s+2)),outputs:[capital(p,h.capital)],signers:[funder,sponsor]});
 const [c3]=add('observe',{states:[spend(c2,con(5,rd(r1.ref)))],references:[r1],funding:funding(fixedRef(s+3)),outputs:[capital(p,h.capital)],signers:[funder,sponsor]});
 const [r2]=add('close',{states:[spend(r1,con(1))],funding:funding(fixedRef(s+4)),outputs:[root(p,h.root,true,true,true)],signers:[owner,sponsor]});
 add('retire',retirePlan(p,r2,c3,h,fixedRef(s+5)));return {p,plans,r0,r1,r2,c1,c2,c3};}
export function retirePlan(p,r,c,h,f){const cp=c.token.slice(0,56);return {states:[spend(r,con(2,rd(c.ref))),spend(c,con(3,rd(r.ref)))],funding:funding(f),outputs:[root(p,h.root,true,false,true),refund(cp,c.ref)],mint:mint(cp,capitalToken,-1,con(2,rd(r.ref),rd(c.ref))),signers:[sponsor]};}
// Foreign state is created by two separate real mint purposes, both using Pf.
export function foreignGenesis(p,h,which){const isRoot=which==='root';return {states:[],funding:funding(fixedRef(isRoot?3002:3003)),outputs:[isRoot?root(p,h.root,true,true):capital(p,h.capital)],mint:mint(p,isRoot?rootToken:capitalToken,1,con(0)),signers:[sponsor]};}
export function attacks(a,b,froot,fcap,h){const base=a.plans.at(-1).plan;const badCounter={...base,outputs:[root(a.p,h.root,true,true,true),base.outputs[1]]};const badPay={...base,outputs:[base.outputs[0],refund(a.p,a.c3.ref,sponsor)]};const badRoute={...base,states:[base.states[0],spend(a.c3,con(4))]};const observe=a.plans.find(x=>x.name==='observe').plan;const refAttack=(r)=>({...observe,references:[r],states:[spend(a.c2,con(5,rd(r.ref)))]});return [
 ['wrong-counter',badCounter],['wrong-payment',badPay],['wrong-redeemer',badRoute],['cross-instance-retire',retirePlan(a.p,a.r2,b.c3,h,fixedRef(4001))],['foreign-retire',retirePlan(a.p,a.r2,fcap,h,fixedRef(4002))],['cross-instance-reference',refAttack(b.r1)],['foreign-reference',refAttack(froot)],['wrong-capital-destination',{...a.plans[2].plan,outputs:[capital(a.p,h.root)]}],['wrong-genesis-destination',{...a.plans[0].plan,outputs:[root(a.p,h.capital)]}]];}
