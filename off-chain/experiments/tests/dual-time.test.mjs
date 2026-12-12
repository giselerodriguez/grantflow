import test from 'node:test';
import assert from 'node:assert/strict';
import * as t from '../../coordination/dual-time.mjs';
import { MAX_U64 } from '../../coordination/dual-arithmetic.mjs';
import { initialDualNeed, reviseValuation, creditDualNeed } from '../../coordination/dual-valuation.mjs';
import { initialDualAgreement, reviseAgreement, debitDualAgreement } from '../../coordination/dual-agreement.mjs';
const w=(validFrom,validUntil)=>({validFrom,validUntil});
const range=(lo,hi,li=true,ui=false)=>({lowerBound:{kind:'finite',value:lo,inclusive:li},upperBound:{kind:'finite',value:hi,inclusive:ui}});
const scopes=()=>({project:w(0n,300n),commitment:w(20n,240n),agreement:w(30n,220n),valuation:w(40n,210n),authorization:w(60n,180n),rate:w(50n,190n),authority:w(10n,250n),rules:w(15n,230n)});

test('window_zero_origin',()=>{assert.equal(t.validWindow(w(0n,1n)),true);});

test('window_empty',()=>{assert.equal(t.validWindow(w(1n,1n)),false);});

test('window_reversed',()=>{assert.equal(t.validWindow(w(2n,1n)),false);});

test('window_negative',()=>{assert.equal(t.validWindow(w(-1n,1n)),false);});

test('window_max_end',()=>{assert.equal(t.validWindow(w(0n,MAX_U64)),true);});

test('window_overflow_end',()=>{assert.equal(t.validWindow(w(0n,MAX_U64+1n)),false);});

test('window_last_unit',()=>{assert.equal(t.validWindow(w(18446744073709551614n,MAX_U64)),true);});

test('window_max_empty',()=>{assert.equal(t.validWindow(w(MAX_U64,MAX_U64)),false);});

test('intersection_equal',()=>{assert.deepEqual(t.intersectWindows(w(1n,5n),w(1n,5n)),w(1n,5n));});

test('intersection_nested',()=>{assert.deepEqual(t.intersectWindows(w(1n,8n),w(2n,4n)),w(2n,4n));});

test('intersection_overlap',()=>{assert.deepEqual(t.intersectWindows(w(1n,5n),w(3n,9n)),w(3n,5n));});

test('intersection_touch',()=>{assert.deepEqual(t.intersectWindows(w(1n,3n),w(3n,5n)),null);});

test('intersection_disjoint',()=>{assert.deepEqual(t.intersectWindows(w(1n,2n),w(3n,5n)),null);});

test('intersection_invalid_left',()=>{assert.deepEqual(t.intersectWindows(w(1n,1n),w(0n,5n)),null);});

test('intersection_invalid_right',()=>{assert.deepEqual(t.intersectWindows(w(0n,5n),w(-1n,2n)),null);});

test('containment_equal',()=>{assert.equal(t.withinWindow(w(10n,20n),w(10n,20n)),true);});

test('containment_inner',()=>{assert.equal(t.withinWindow(w(11n,19n),w(10n,20n)),true);});

test('containment_end_exact',()=>{assert.equal(t.withinWindow(w(19n,20n),w(10n,20n)),true);});

test('containment_start_exact',()=>{assert.equal(t.withinWindow(w(10n,11n),w(10n,20n)),true);});

test('containment_early',()=>{assert.equal(t.withinWindow(w(9n,11n),w(10n,20n)),false);});

test('containment_late',()=>{assert.equal(t.withinWindow(w(19n,21n),w(10n,20n)),false);});

test('containment_at_expiry',()=>{assert.equal(t.withinWindow(w(20n,21n),w(10n,20n)),false);});

test('containment_empty',()=>{assert.equal(t.withinWindow(w(20n,20n),w(10n,20n)),false);});

test('containment_invalid_allowed',()=>{assert.equal(t.withinWindow(w(10n,20n),w(20n,10n)),false);});

test('containment_spans_all',()=>{assert.equal(t.withinWindow(w(9n,21n),w(10n,20n)),false);});

test('ledger_canonical',()=>{assert.deepEqual(t.ledgerWindow(range(10n,20n,true,false)),w(10n,20n));});

test('ledger_open_lower',()=>{assert.deepEqual(t.ledgerWindow(range(10n,20n,false,false)),null);});

test('ledger_closed_upper',()=>{assert.deepEqual(t.ledgerWindow(range(10n,20n,true,true)),null);});

test('ledger_both_wrong',()=>{assert.deepEqual(t.ledgerWindow(range(10n,20n,false,true)),null);});

test('ledger_empty',()=>{assert.deepEqual(t.ledgerWindow(range(10n,10n,true,false)),null);});

test('ledger_reversed',()=>{assert.deepEqual(t.ledgerWindow(range(20n,10n,true,false)),null);});

test('ledger_negative',()=>{assert.deepEqual(t.ledgerWindow(range(-1n,20n,true,false)),null);});

test('ledger_max',()=>{assert.deepEqual(t.ledgerWindow(range(0n,MAX_U64,true,false)),w(0n,MAX_U64));});

test('ledger_overflow',()=>{assert.deepEqual(t.ledgerWindow(range(0n,MAX_U64+1n,true,false)),null);});

test('ledger_unbounded_lower',()=>{const r=range(10n,20n);r.lowerBound={kind:"negativeInfinity",inclusive:true};assert.equal(t.ledgerWindow(r),null);});

test('ledger_unbounded_upper',()=>{const r=range(10n,20n);r.upperBound={kind:"positiveInfinity",inclusive:true};assert.equal(t.ledgerWindow(r),null);});

test('ledger_impossible_lower',()=>{const r=range(10n,20n);r.lowerBound={kind:"positiveInfinity",inclusive:true};assert.equal(t.ledgerWindow(r),null);});

test('ledger_impossible_upper',()=>{const r=range(10n,20n);r.upperBound={kind:"negativeInfinity",inclusive:true};assert.equal(t.ledgerWindow(r),null);});

test('settlement_intersection',()=>{assert.deepEqual(t.settlementWindow(scopes()),w(60n,180n));});

test('settlement_exact',()=>{assert.equal(t.settlementTimeAllowed(w(60n,180n),scopes()),true);});

test('settlement_crosses_end',()=>{assert.equal(t.settlementTimeAllowed(w(60n,181n),scopes()),false);});

test('settlement_crosses_start',()=>{assert.equal(t.settlementTimeAllowed(w(59n,180n),scopes()),false);});

test('project_expired',()=>{const s=scopes();s.project=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('project_not_started',()=>{const s=scopes();s.project=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('commitment_expired',()=>{const s=scopes();s.commitment=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('commitment_not_started',()=>{const s=scopes();s.commitment=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('agreement_expired',()=>{const s=scopes();s.agreement=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('agreement_not_started',()=>{const s=scopes();s.agreement=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('valuation_expired',()=>{const s=scopes();s.valuation=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('valuation_not_started',()=>{const s=scopes();s.valuation=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('authorization_expired',()=>{const s=scopes();s.authorization=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('authorization_not_started',()=>{const s=scopes();s.authorization=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('rate_expired',()=>{const s=scopes();s.rate=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('rate_not_started',()=>{const s=scopes();s.rate=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('authority_expired',()=>{const s=scopes();s.authority=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('authority_not_started',()=>{const s=scopes();s.authority=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('rules_expired',()=>{const s=scopes();s.rules=w(0n,100n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('rules_not_started',()=>{const s=scopes();s.rules=w(120n,300n);assert.equal(t.settlementTimeAllowed(w(100n,110n),s),false);});

test('settlement_no_intersection',()=>{const s=scopes();s.rate=w(180n,200n);assert.equal(t.settlementWindow(s),null);});

test('settlement_invalid_scope',()=>{const s=scopes();s.rules=w(100n,100n);assert.equal(t.settlementWindow(s),null);});

test('ledger_settlement_valid',()=>{assert.ok(t.ledgerSettlementTimeAllowed(range(60n,180n),scopes()));});

test('ledger_settlement_bad_upper',()=>{assert.equal(t.ledgerSettlementTimeAllowed(range(60n,180n,true,true),scopes()),false);});

test('recovery_before',()=>{assert.equal(t.expiryTimeReached(w(100n,110n),w(20n,120n)),false);});

test('recovery_cross',()=>{assert.equal(t.expiryTimeReached(w(119n,121n),w(20n,120n)),false);});

test('recovery_exact',()=>{assert.equal(t.expiryTimeReached(w(120n,121n),w(20n,120n)),true);});

test('recovery_after',()=>{assert.equal(t.expiryTimeReached(w(121n,130n),w(20n,120n)),true);});

test('recovery_empty',()=>{assert.equal(t.expiryTimeReached(w(120n,120n),w(20n,120n)),false);});

test('recovery_invalid_own',()=>{assert.equal(t.expiryTimeReached(w(120n,121n),w(120n,120n)),false);});

test('ledger_recovery_exact',()=>{assert.ok(t.ledgerExpiryTimeReached(range(120n,121n),w(20n,120n)));});

test('ledger_recovery_bad_range',()=>{assert.equal(t.ledgerExpiryTimeReached(range(120n,121n,false,false),w(20n,120n)),false);});

test('extension_project_not_authorization',()=>{const s=scopes();s.project=w(0n,500n);assert.equal(t.settlementTimeAllowed(w(180n,181n),s),false);});

test('extension_valuation_not_commitment',()=>{const s=scopes();s.commitment=w(20n,100n);s.valuation=w(40n,500n);assert.equal(t.settlementTimeAllowed(w(100n,101n),s),false);});

test('recovery_not_conditioned_on_project',()=>{const s=scopes();s.commitment=w(20n,100n);assert.ok(t.expiryTimeReached(w(100n,101n),s.commitment));assert.equal(t.settlementTimeAllowed(w(100n,101n),s),false);});

test('strict BigInt, fields and missing scopes',()=>{
  for(const bad of [null,undefined,[],{validFrom:0,validUntil:1n},{validFrom:'0',validUntil:1n},{...w(0n,1n),extra:0},Object.create(w(0n,1n)),{get validFrom(){throw Error('getter')},validUntil:1n}]) assert.equal(t.validWindow(bad),false);
  for(const key of Object.keys(scopes())){const s=scopes();delete s[key];assert.equal(t.settlementWindow(s),null);}
  assert.equal(t.settlementWindow({...scopes(),extra:w(0n,300n)}),null);
  assert.equal(t.ledgerWindow(range(10n,20n,1,false)),null);
  assert.equal(t.ledgerWindow(range(10n,20n,true,0)),null);
});
test('interseccion y contencion contra conjuntos de instantes discretos',()=>{
  let count=0;
  const set=(a,b)=>Array.from({length:Math.max(0,b-a)},(_,i)=>i+a);
  for(let a=0;a<8;a++)for(let b=a+1;b<=8;b++)for(let c=0;c<8;c++)for(let d=c+1;d<=8;d++){
    const x=w(BigInt(a),BigInt(b)),y=w(BigInt(c),BigInt(d));
    const left=set(a,b),right=set(c,d),intersection=left.filter(i=>right.includes(i));
    const expected=intersection.length?w(BigInt(intersection[0]),BigInt(intersection.at(-1)+1)):null;
    assert.deepEqual(t.intersectWindows(x,y),expected);
    assert.equal(t.withinWindow(x,y),left.every(i=>right.includes(i)));
    assert.equal(t.expiryTimeReached(x,y),left.every(i=>i>=d));count++;
  }
  assert.equal(count,1296);
});
test('combinacion de ocho ventanas contra oraculo de pertenencia (6561 casos)',()=>{
  const keys=Object.keys(scopes()), options=[w(0n,4n),w(1n,5n),w(3n,6n)];
  for(let i=0;i<6561;i++){
    let n=i;const s={};for(const k of keys){s[k]=options[n%3];n=Math.floor(n/3);}
    const eligible=[0n,1n,2n,3n,4n,5n].filter(x=>Object.values(s).every(a=>x>=a.validFrom&&x<a.validUntil));
    assert.deepEqual(t.settlementWindow(s),eligible.length?w(eligible[0],eligible.at(-1)+1n):null);
    for(let lo=0n;lo<6n;lo++)for(let hi=lo+1n;hi<=6n;hi++){
      const instants=Array.from({length:Number(hi-lo)},(_,j)=>lo+BigInt(j));
      assert.equal(t.settlementTimeAllowed(w(lo,hi),s),instants.every(x=>eligible.includes(x)));
    }
  }
});
test('revision de valoracion y acuerdo conserva vigencias ajenas y version de orden',()=>{
  const id={projectPolicy:'11'.repeat(28),obligationKey:'22'.repeat(32),category:'01',recipient:'33'.repeat(28),valuationAuthority:'44'.repeat(28),mode:'PARTIAL_ALLOWED'};
  const val={version:1n,amount:100n,evidenceHash:'55'.repeat(32),...w(40n,210n)};
  const n=initialDualNeed(id,val);
  const a=initialDualAgreement({projectPolicy:id.projectPolicy,agreementId:'66'.repeat(32),funder:'77'.repeat(28)}, {version:1n,evidenceHash:val.evidenceHash,...w(30n,220n)}, {totalLimit:100n,spent:0n,categories:[{category:'01',limit:100n,spent:0n}],needs:[{obligationKey:id.obligationKey,category:'01',limit:100n,spent:0n}]});
  const s=scopes();const tx=w(100n,110n);
  assert.ok(t.settlementTimeAllowed(tx,s));
  assert.equal(creditDualNeed(n,1n,7n,1n,100n).paid,7n);
  assert.equal(debitDualAgreement(a,1n,7n,[{obligationKey:id.obligationKey,category:'01',lovelace:1n}]).budget.spent,7n);
  const n2=reviseValuation(n,1n,{...val,version:2n,validUntil:280n});
  const a2=reviseAgreement(a,1n,{...a.terms,version:2n,validUntil:290n},a.budget);
  s.valuation=w(n2.valuation.validFrom,n2.valuation.validUntil);s.agreement=w(a2.terms.validFrom,a2.terms.validUntil);
  assert.equal(t.settlementTimeAllowed(w(180n,181n),s),false);
  assert.equal(creditDualNeed(n2,1n,7n,1n,100n),null);
  assert.equal(debitDualAgreement(a2,1n,7n,[{obligationKey:id.obligationKey,category:'01',lovelace:1n}]),null);
  assert.ok(t.settlementTimeAllowed(tx,s)); // time alone cannot authorize an old order
});

test('compromisos del mismo acuerdo mantienen elegibilidad independiente',()=>{
  const a=scopes(),b=scopes();a.commitment=w(20n,100n);
  const tx=w(100n,110n);
  assert.equal(t.settlementTimeAllowed(tx,a),false);
  assert.equal(t.settlementTimeAllowed(tx,b),true);
  assert.ok(t.expiryTimeReached(tx,a.commitment));
  assert.equal(t.expiryTimeReached(tx,b.commitment),false);
});
test('ultimo intervalo representable permite recuperar si vencimiento es menor al maximo',()=>{
  assert.ok(t.expiryTimeReached(w(MAX_U64-1n,MAX_U64),w(0n,MAX_U64-1n)));
  assert.equal(t.expiryTimeReached(w(MAX_U64-1n,MAX_U64),w(0n,MAX_U64)),false);
});
