// Datos sintéticos compartidos entre la prueba de composición y el laboratorio Mesh.
import {createHash} from 'node:crypto';
import {con,hex,dataRef,identities,linkedContext,readLinkedSnapshot} from '../../coordination/linked-settlement-builder.mjs';
import {solve} from '../../allocation-engine/solve.mjs';
export const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
export const ada=1_000_000n;
export function linkedFixture(blueprintBytes,mesh,codec,encodeData,contextFactory=linkedContext){
 const I=identities(codec.blake),funder='22'.repeat(28),payer='33'.repeat(28),recipient='44'.repeat(28),deposit=5n*ada;
 const input={blueprintBytes,expectedBlueprintSha256:createHash('sha256').update(blueprintBytes).digest('hex'),seed:ref(100),opener:'11'.repeat(28),agreementHash:'55'.repeat(32),networkMagic:1,namespace:hex('LAB'),orderReference:hex('ORDER-001'),receiptDeposit:deposit,changeAddress:mesh.serializeAddressObj(mesh.pubKeyAddress(payer),0)};
 const c=contextFactory(input,mesh),p=c.policy;
 const utxo=(n,address,coin,token,d)=>({input:ref(n),output:{address,amount:[{unit:'lovelace',quantity:String(coin)},...(token?[{unit:p+token,quantity:'1'}]:[])],...(d?{plutusData:encodeData(d)}:{})}});
 const st=(n,coin,token,d)=>utxo(n,c.address,coin,token,con(0,d));
 const catE=hex('E'),catS=hex('S'),n1='01'.repeat(32),n2='02'.repeat(32),agreementRef=hex('AGREEMENT-001'),g=I.agreement(funder,agreementRef);
 input.root=st(1,deposit,hex('PROJECT'),[1n,input.agreementHash,con(0),2n,deposit]);
 input.agreements=[st(2,deposit,I.agreementToken(g),[3n,p,g,funder,agreementRef,'66'.repeat(32),[catE,catS],con(0,[130n*ada,0n,[con(0,[catE,100n*ada,0n]),con(0,[catS,30n*ada,0n])],[con(0,[n1,catE,100n*ada,0n]),con(0,[n2,catS,30n*ada,0n])]]),deposit])];
 input.commitments=[70n,60n].map((n,i)=>{const r=ref(200+i),id=I.commitment(r);return st(3+i,n*ada+deposit,id,[1n,p,id,dataRef(r),g,funder,n*ada,0n,0n,n*ada,deposit]);});
 input.needs=[[n1,catE,100n],[n2,catS,30n]].map(([id,cat,n],i)=>st(5+i,deposit,I.need(id),[p,id,cat,n*ada,0n,recipient,'77'.repeat(32),deposit]));
 input.predecessor=st(7,deposit,hex('ORDERS'),[p,con(0,[con(1),con(1)]),con(1),deposit]);
 input.funding=utxo(8,input.changeAddress,100n*ada);input.collateral=utxo(9,input.changeAddress,20n*ada);input.referenceScript=utxo(10,input.changeAddress,100n*ada);input.referenceScript.output.scriptRef=mesh.resolveScriptRef(c.script);input.referenceScript.output.scriptHash=p;
 const {projection}=readLinkedSnapshot(input,c,codec);input.contextHash=projection.contextHash;input.solution=solve(projection.problem);
 return {input,c,projection};
}
