import {createHash} from 'node:crypto';
import {check,hex,decode,canonical,cdata} from './preprod-cofunding-audit.mjs';
import {vectors} from './preprod-second-need-audit.mjs';
import {chooseRegistryInterval} from './preprod-registry-interval.mjs';
import {sameSet} from './preprod-security-need-confirmation.mjs';
const names=['wallet','project','funderWallet','recipient','C','D','E','F','G'];
const baselineName='preprod-saturation-commitment-g-submit-2026-12-11T18-49-13-210Z.json';
const baselineSha='21fd64aef9f4c026c72254a7dcb5526b9c8279af8d032e2147f6064e25a6e6d7';
const namespace=hex('GRANTFLOW-PREPROD'),category=hex('EQUIPMENT'),deposit=5000000n,approved=10000000n;
// Se fija antes de medir: 004–012 y 028 para cubrir también el intervalo del centinela.
const plan=Object.freeze([4,5,6,7,8,9,10,11,12,28].map(i=>`EQUIPMENT-${String(i).padStart(3,'0')}`));
const history=['EQUIPMENT-001','EQUIPMENT-002','EQUIPMENT-003'];
const sha=x=>createHash('sha256').update(x).digest('hex');
const con=(alternative,fields)=>({alternative,fields});
const ref=u=>({txHash:u.tx_hash,outputIndex:u.output_index});
const has=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
const coin=u=>{check(u?.amount?.length===1&&u.amount[0].unit==='lovelace'&&/^\d+$/.test(u.amount[0].quantity)&&!u.inline_datum&&!u.data_hash&&!u.reference_script_hash,'Fondeo no puro');return BigInt(u.amount[0].quantity);};
const sameSnapshot=(a,b)=>a&&b&&Object.keys(a).length===9&&Object.keys(b).length===9&&names.every(k=>Array.isArray(a[k])&&Array.isArray(b[k])&&sameSet(a[k],b[k]));
function parseArgs(args){
 check(args.length===6&&args[0]==='--evaluate-preprod'&&args[2]==='--previous'&&args[4]==='--previous-sha','Uso: --evaluate-preprod 01..10 --previous archivo --previous-sha SHA256');
 const [,id,,previousName,,previousSha]=args;
 check(/^(0[1-9]|10)$/.test(id)&&/^[0-9a-f]{64}$/.test(previousSha),'Paso o SHA inválido');
 const index=Number(id)-1;
 if(index===0)check(previousName===baselineName&&previousSha===baselineSha,'Base G no auditada');
 else check(new RegExp(`^preprod-saturation-need-${String(index).padStart(2,'0')}-submit-[0-9TZ-]+\\.json$`).test(previousName),'Predecesor fuera de secuencia');
 return {id,index,previousName,previousSha};
}
function defineNeed(state,opening,publication,funding,base,previous,index){
 check(Number.isInteger(index)&&index>=0&&index<plan.length,'Paso inválido');
 const {address,opener,policyId,scriptAddress,agreementHash,collateral}=opening.definition;
 check(base.experiment==='GF-PREPROD-P9-A2-G-B'&&base.status==='observed_and_checked'&&base.networkMagic===1&&base.after.project.length===18&&base.definition.counter===6&&base.policyId===policyId&&Object.values(base.checks).every(v=>v===true),'Base G inválida');
 check(previous.status==='observed_and_checked'&&previous.network==='preprod'&&previous.networkMagic===1&&previous.signed===true&&previous.submitted===true&&previous.submissionObserved===true&&previous.checks&&Object.keys(previous.checks).length>0&&Object.values(previous.checks).every(v=>v===true),'Predecesor no conciliado');
 if(index===0)check(previous.txHash===base.txHash&&sameSnapshot(previous.after,base.after),'Base distinta');
 else check(previous.experiment===`GF-PREPROD-P9-B-${String(index).padStart(2,'0')}-B`&&previous.definition.name===plan[index-1]&&previous.policyId===policyId,'Predecesor fuera de secuencia');
 check(sameSnapshot(state,previous.after)&&state.project.length===18+2*index,'Estado contractual distinto');
 for(const k of names.filter(k=>!['wallet','project'].includes(k)))check(sameSet(state[k],base.after[k]),`Conjunto ${k} modificado`);
 const token=name=>{const found=state.project.filter(u=>u.amount.some(a=>a.unit===policyId+name&&a.quantity==='1'));check(found.length===1,'NFT ausente o duplicado');return found[0];};
 const root=token(hex('PROJECT'));check(has(root,base.roles.PROJECT)&&canonical(decode(root.inline_datum,true))===canonical(cdata(con(0,[1,agreementHash,con(0,[]),7,deposit]))),'Raíz modificada');
 const registryTokens=new Set([hex('REGISTRY'),...history.map(n=>vectors(namespace,n).registry.hash)]);
 const stable=base.after.project.filter(u=>!u.amount.some(a=>registryTokens.has(a.unit.slice(policyId.length))));
 check(stable.every(u=>sameSet([token(u.amount.find(a=>a.unit.startsWith(policyId)).unit.slice(policyId.length))],[u])),'Estado histórico modificado');
 const recipientAddress=base.after.recipient[0].address;
 const paidNeed=token(vectors(namespace,history[0]).need.hash);
 const recipient=decode(paidNeed.inline_datum,true).value[5].toString('hex');
 for(const n of plan.slice(0,index)){
  const v=vectors(namespace,n),u=token(v.need.hash),expected=con(0,[policyId,v.obligation.hash,category,approved,0,recipient,sha(`GRANTFLOW/PREPROD/${n}/EVIDENCE`),deposit]);
  check(u.address===scriptAddress&&u.amount.length===2&&u.amount.some(a=>a.unit==='lovelace'&&a.quantity==='5000000')&&canonical(decode(u.inline_datum,true))===canonical(cdata(expected)),'Necesidad anterior alterada');
 }
 const fundRef=index===0?funding.roles.infrastructure:previous.roles.change;
 const fund=state.wallet.find(u=>has(u,fundRef)),col=state.wallet.find(u=>has(u,collateral)),holder=state.wallet.find(u=>has(u,publication.reference));
 check(fund&&col&&holder&&coin(fund)>15000000n&&coin(col)===10000000n&&holder.reference_script_hash===policyId&&holder.amount.length===1&&holder.amount[0].quantity==='49383980','Roles de infraestructura inválidos');
 check(fund.address===address&&col.address===address&&holder.address===address&&!has(fund,collateral)&&!has(fund,publication.reference),'Dirección o solapamiento de roles');
 check(sameSet(state.wallet.filter(u=>!has(u,fundRef)),base.after.wallet.filter(u=>!has(u,funding.roles.infrastructure))),'Fondos externos históricos modificados');
 if(index===0)check(coin(fund)===250000000n,'Fondeo inicial distinto');
 else check(coin(fund)===BigInt(previous.roles.change.lovelace)&&fund.tx_hash===previous.txHash&&fund.output_index===3,'Cambio anterior inválido');
 const name=plan[index],v=vectors(namespace,name),obligationKey=v.obligation.hash,nodeName=v.registry.hash,needName=v.need.hash,evidenceHash=sha(`GRANTFLOW/PREPROD/${name}/EVIDENCE`);
 const identities=[...history,...plan.slice(0,index)].map(n=>vectors(namespace,n).obligation.hash);
 const {interval,predecessorName,predecessor,nextPred,nextNode}=chooseRegistryInterval(state.project,policyId,identities,obligationKey,scriptAddress);
 check(!state.project.some(u=>u.amount.some(a=>[policyId+nodeName,policyId+needName].includes(a.unit))),'NFT ya existe');
 const nextNeed=con(0,[policyId,obligationKey,category,approved,0,recipient,evidenceHash,deposit]);
 const spendRedeemer=con(1,[obligationKey]),mintRedeemer=con(2,[con(0,[namespace,hex(name),category,approved,recipient,evidenceHash,deposit,deposit])]);
 return {step:String(index+1).padStart(2,'0'),address,opener,policyId,scriptAddress,agreementHash,category,approved:String(approved),deposit:String(deposit),name,namespace,recipient,paymentAddress:recipientAddress,evidenceHash,root:ref(root),predecessor:ref(predecessor),predecessorName,interval,identities,funding:ref(fund),fundingLovelace:String(coin(fund)),collateral:ref(col),reference:ref(holder),vectors:v,obligationKey,nodeName,needName,nextPred,nextNode,nextNeed,spendRedeemer,mintRedeemer};
}
export {plan,baselineName,baselineSha,parseArgs,defineNeed,sameSnapshot};
