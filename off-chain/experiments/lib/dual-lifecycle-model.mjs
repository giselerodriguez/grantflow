// FIX-005A: ORACULO ABSTRACTO DE LABORATORIO. No importar desde producto.
// Claves pequeñas, cantidades enteras acotadas en exploración, tiempo discreto.
// Los permisos son hipótesis, no evidencias. Los ghosts son sólo para comprobar
// inducción; no representan datums ni búsquedas de historial en el ledger.
import assert from 'node:assert/strict';
class ModelRejection extends Error {}
const req = (ok, why) => { if (!ok) throw new ModelRejection(why); };
const nat = x => Number.isSafeInteger(x) && x >= 0;
const pos = x => nat(x) && x > 0;
const own = (o,k) => Object.hasOwn(o,k);
const kinds = ['agreement','need','order'];
const key = x => typeof x === 'string' && /^[a-z0-9]{1,8}$/.test(x) && !['constructor','prototype'].includes(x);
export function initial() {
  return { phase:'Unopened', time:0, count:0, early:false, registry:{}, agreements:{}, needs:{}, commitments:{}, spentSeeds:[], ghost:{opened:0, agreement:[],need:[],order:[],commitment:[],retired:[], terminal:{}, paid:{},spent:{}} };
}
const active = s => s.phase === 'Open' && s.time < 2;
function insert(s,k,id,previous) {
  req(key(id),'KEY');
  const xs=s.registry[k];
  const i=previous===null?-1:xs.indexOf(previous);
  req(previous===null||i>=0,'PREDECESSOR');
  req((i===-1||xs[i]<id)&&(i+1===xs.length||id<xs[i+1]),'INTERVAL');
  xs.splice(i+1,0,id); s.ghost[k].push(id); s.ghost[k].sort();
}
function seed(s,id){req(key(id)&&!s.spentSeeds.includes(id),'SEED');s.spentSeeds.push(id);s.spentSeeds.sort();}
export function transition(before,a){
  const s=structuredClone(before);
  switch(a.op){
    case 'tick': req(s.time<2,'TIME');s.time++;break;
    case 'open':
      req(s.phase==='Unopened'&&s.time<2&&a.permit===true&&a.owners===true,'GENESIS');
      seed(s,'genesis');s.phase='Open';s.early=a.early===true;s.ghost.opened++;
      s.registry={agreement:[],need:[],order:[]};break;
    case 'agreement':
    case 'need': {
      req(active(s)&&a.permit===true&&a.owners===true,'ISSUE');
      insert(s,a.op,a.id,a.previous);
      if(a.op==='agreement'){s.agreements[a.id]={spent:0,limit:2};s.ghost.spent[a.id]=0;}
      else{s.needs[a.id]={paid:0,valuation:2,authorization:2};s.ghost.paid[a.id]=0;}
      break;
    }
    case 'commit':
      req(active(s)&&a.permit===true&&a.owners===true&&own(s.agreements,a.agreement),'COMMIT');
      req(pos(a.amount)&&[1,2].includes(a.expiry)&&s.time<a.expiry,'TERMS');
      req(!own(s.commitments,a.id),'IDENTITY');seed(s,a.id);
      s.commitments[a.id]={agreement:a.agreement,C:a.amount,D:0,R:0,S:a.amount,expiry:a.expiry};s.count++;
      s.ghost.commitment.push(a.id);s.ghost.commitment.sort();break;
    case 'amplify': {
      const c=s.commitments[a.id];req(active(s)&&own(s.commitments,a.id)&&s.time<c.expiry&&a.permit===true&&pos(a.amount),'AMPLIFY');
      req(nat(c.C+a.amount),'OVERFLOW');c.C+=a.amount;c.S+=a.amount;break;
    }
    case 'revise-agreement':
      req(active(s)&&a.permit===true&&own(s.agreements,a.id)&&nat(a.limit),'REVISION');s.agreements[a.id].limit=a.limit;break;
    case 'revise-need':
      req(active(s)&&a.permit===true&&own(s.needs,a.id)&&nat(a.valuation)&&nat(a.authorization),'REVISION');
      s.needs[a.id].valuation=a.valuation;s.needs[a.id].authorization=a.authorization;break;
    case 'settle': {
      const c=s.commitments[a.commitment],n=s.needs[a.need];
      req(active(s)&&a.permit===true&&own(s.commitments,a.commitment)&&own(s.needs,a.need)&&s.time<c.expiry,'SETTLE');
      const g=s.agreements[c.agreement];req(pos(a.amount)&&a.amount<=c.S&&a.amount<=g.limit-g.spent&&a.amount<=n.valuation-n.paid&&a.amount<=n.authorization-n.paid,'LIMIT');
      insert(s,'order',a.order,a.previous);c.S-=a.amount;c.D+=a.amount;g.spent+=a.amount;n.paid+=a.amount;s.ghost.spent[c.agreement]+=a.amount;s.ghost.paid[a.need]+=a.amount;break;
    }
    case 'begin': req(s.phase==='Open'&&(s.time>=2||(s.early&&a.permit===true)),'CLOSE_AUTH');s.phase='Closing';break;
    case 'refund':
    case 'retire': {
      req(own(s.commitments,a.id),'COMMITMENT');const c=s.commitments[a.id];
      req(s.phase==='Closing'||(s.phase==='Open'&&(s.time>=c.expiry||(a.op==='retire'&&c.S===0&&a.permit===true))),'RECOVERY');
      req(a.op!=='refund'||c.S>0,'EMPTY_REFUND');c.R+=c.S;c.S=0;
      if(a.op==='retire'){req(s.count>0,'COUNTER');s.ghost.retired.push(a.id);s.ghost.retired.sort();s.ghost.terminal[a.id]={C:c.C,D:c.D,R:c.R,S:c.S};delete s.commitments[a.id];s.count--;}
      break;
    }
    case 'finish':req(s.phase==='Closing'&&s.count===0,'LIVE');s.phase='Closed';break;
    case 'cleanup': {
      req(s.phase==='Closed'&&kinds.includes(a.kind),'CLEANUP');const xs=s.registry[a.kind];
      req(xs.length>0&&xs[0]===a.id,'HEAD');xs.shift();
      if(a.kind==='agreement')delete s.agreements[a.id];if(a.kind==='need')delete s.needs[a.id];break;
    }
    case 'destroy':
      req(s.phase==='Closed'&&s.count===0&&kinds.every(k=>s.registry[k].length===0),'PENDING');s.registry={};s.phase='Retired';break;
    default:throw new Error('OP');
  }
  assertInvariant(s);return s;
}
export function assertInvariant(s){
  assert.equal(s.count,Object.keys(s.commitments).length,'contador');
  assert.ok(s.ghost.opened<=1,'genesis único');
  assert.equal(s.spentSeeds.includes('genesis'),s.ghost.opened===1);
  assert.deepEqual([...Object.keys(s.commitments),...s.ghost.retired].sort(),s.ghost.commitment,'compromisos emitidos = vivos + retirados');
  assert.equal(new Set(s.spentSeeds).size,s.spentSeeds.length);
  for(const [id,c] of Object.entries(s.commitments)){
    assert.ok(s.spentSeeds.includes(id));assert.ok(own(s.agreements,c.agreement));assert.ok([c.C,c.D,c.R,c.S].every(nat));assert.equal(c.C,c.D+c.R+c.S);
  }
  assert.deepEqual(Object.keys(s.ghost.terminal).sort(),s.ghost.retired);
  for(const c of Object.values(s.ghost.terminal)){assert.ok([c.C,c.D,c.R,c.S].every(nat));assert.equal(c.C,c.D+c.R);assert.equal(c.S,0);}
  for(const k of kinds){
    const seen=s.ghost[k];assert.equal(seen.length,new Set(seen).size,'identidad histórica única');
    const xs=s.registry[k]??[];assert.deepEqual(xs,[...new Set(xs)].sort());assert.ok(xs.every(x=>seen.includes(x)));
    if(s.phase==='Open'||s.phase==='Closing')assert.deepEqual(xs,seen,'registro completo activo');
    if(k!=='order')assert.deepEqual(Object.keys(k==='agreement'?s.agreements:s.needs).sort(),xs,'biyección');
  }
  for(const [k,a] of Object.entries(s.agreements))assert.equal(a.spent,s.ghost.spent[k]);
  for(const [k,n] of Object.entries(s.needs))assert.equal(n.paid,s.ghost.paid[k]);
  if(['Closed','Retired'].includes(s.phase))assert.equal(s.count,0);
  if(s.phase==='Retired'){assert.deepEqual(s.registry,{});assert.equal(s.ghost.opened,1);}
  return true;
}
// Exploración de un alfabeto finito explícito. No enumera todas las tx de Cardano.
export function explore(maxDepth=14){
  req(Number.isInteger(maxDepth)&&maxDepth>=0&&maxDepth<=16,'DEPTH');
  const actions=[{op:'open',permit:true,owners:true,early:false},{op:'open',permit:true,owners:true,early:true},{op:'tick'},
    {op:'agreement',id:'a',previous:null,permit:true,owners:true},{op:'need',id:'n',previous:null,permit:true,owners:true},
    ...['c1','c2'].map(id=>({op:'commit',id,agreement:'a',amount:1,expiry:1,permit:true,owners:true})),
    ...['c1','c2'].map(commitment=>({op:'settle',commitment,need:'n',order:'o',previous:null,amount:1,permit:true})),
    {op:'begin',permit:false},{op:'begin',permit:true},{op:'finish'},{op:'destroy'},
    ...['c1','c2'].flatMap(id=>[{op:'refund',id},{op:'retire',id},{op:'retire',id,permit:true}]),
    ...[['agreement','a'],['need','n'],['order','o']].map(([kind,id])=>({op:'cleanup',kind,id}))];
  const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
  const start=initial(),visited=new Set([canonical(start)]),q=[[start,0]],phases={};let accepted=0,rejected=0,expanded=0,deepest=0;
  for(let i=0;i<q.length;i++){
    const [s,d]=q[i];phases[s.phase]=(phases[s.phase]??0)+1;deepest=Math.max(deepest,d);
    if(d===maxDepth)continue;expanded++;
    for(const a of actions){let t;try{t=transition(s,a);}catch(e){if(!(e instanceof ModelRejection))throw e;rejected++;continue;}
      accepted++;const k=canonical(t);if(!visited.has(k)){visited.add(k);q.push([t,d+1]);}
    }
  }
  return {maxDepth,alphabet:actions.length,states:visited.size,expanded,accepted,rejected,deepest,phases};
}
