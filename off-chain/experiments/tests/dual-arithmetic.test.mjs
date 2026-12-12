import test from 'node:test';
import assert from 'node:assert/strict';
import * as dual from '../../coordination/dual-arithmetic.mjs';

// Vectores fijos idénticos a los de dual_arithmetic_test.ak.
test('derive_rate_01', () => assert.equal(dual.deriveRate(10n, 3n, 5n), 6n));
test('derive_rate_02', () => assert.equal(dual.deriveRate(60n, 7n, 3n), 140n));
test('derive_rate_03', () => assert.equal(dual.deriveRate(1n, 1n, 1n), 1n));
test('derive_rate_04', () => assert.equal(dual.deriveRate(18446744073709551615n, 18446744073709551615n, 1n), 340282366920938463426481119284349108225n));
test('derive_rate_05', () => assert.equal(dual.deriveRate(18446744073709551615n, 1n, 18446744073709551615n), 1n));
test('derive_rate_06', () => assert.equal(dual.deriveRate(7540113804746346429n, 12200160415121876738n, 7540113804746346429n), 12200160415121876738n));
test('derive_rate_07', () => assert.equal(dual.deriveRate(10n, 6n, 10n), null));
test('derive_rate_08', () => assert.equal(dual.deriveRate(10n, 1n, 3n), null));
test('derive_rate_09', () => assert.equal(dual.deriveRate(0n, 1n, 1n), null));
test('derive_rate_10', () => assert.equal(dual.deriveRate(1n, 0n, 1n), null));
test('derive_rate_11', () => assert.equal(dual.deriveRate(1n, 1n, 0n), null));
test('derive_rate_12', () => assert.equal(dual.deriveRate(-1n, 1n, 1n), null));
test('derive_rate_13', () => assert.equal(dual.deriveRate(1n, -1n, 1n), null));
test('derive_rate_14', () => assert.equal(dual.deriveRate(1n, 1n, -1n), null));
test('derive_rate_15', () => assert.equal(dual.deriveRate(18446744073709551616n, 1n, 1n), null));
test('derive_rate_16', () => assert.equal(dual.deriveRate(1n, 18446744073709551616n, 1n), null));
test('derive_rate_17', () => assert.equal(dual.deriveRate(1n, 1n, 18446744073709551616n), null));
test('recognize_01', () => assert.equal(dual.recognize(7n, 14n), 98n));
test('recognize_02', () => assert.equal(dual.recognize(7n, 0n), 0n));
test('recognize_03', () => assert.equal(dual.recognize(340282366920938463426481119284349108225n, 18446744073709551615n), 6277101735386680762814942322444851025767571854389858533375n));
test('recognize_04', () => assert.equal(dual.recognize(1n, 18446744073709551615n), 18446744073709551615n));
test('recognize_05', () => assert.equal(dual.recognize(1267650600228229401496703205376n, 1152921504606846976n), 1461501637330902918203684832716283019655932542976n));
test('recognize_06', () => assert.equal(dual.recognize(0n, 1n), null));
test('recognize_07', () => assert.equal(dual.recognize(-1n, 1n), null));
test('recognize_08', () => assert.equal(dual.recognize(340282366920938463426481119284349108226n, 1n), null));
test('recognize_09', () => assert.equal(dual.recognize(1n, -1n), null));
test('recognize_10', () => assert.equal(dual.recognize(1n, 18446744073709551616n), null));
test('budget_capacity_01', () => assert.equal(dual.budgetCapacity(7n, 100n), 14n));
test('budget_capacity_02', () => assert.equal(dual.budgetCapacity(7n, 0n), 0n));
test('budget_capacity_03', () => assert.equal(dual.budgetCapacity(7n, 6n), 0n));
test('budget_capacity_04', () => assert.equal(dual.budgetCapacity(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('budget_capacity_05', () => assert.equal(dual.budgetCapacity(340282366920938463426481119284349108225n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 340282366920938463500268095579187314691n));
test('budget_capacity_06', () => assert.equal(dual.budgetCapacity(0n, 1n), null));
test('budget_capacity_07', () => assert.equal(dual.budgetCapacity(-1n, 1n), null));
test('budget_capacity_08', () => assert.equal(dual.budgetCapacity(340282366920938463426481119284349108226n, 1n), null));
test('budget_capacity_09', () => assert.equal(dual.budgetCapacity(1n, -1n), null));
test('budget_capacity_10', () => assert.equal(dual.budgetCapacity(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));
test('budget_remainder_01', () => assert.equal(dual.budgetRemainder(7n, 100n), 2n));
test('budget_remainder_02', () => assert.equal(dual.budgetRemainder(7n, 0n), 0n));
test('budget_remainder_03', () => assert.equal(dual.budgetRemainder(7n, 6n), 6n));
test('budget_remainder_04', () => assert.equal(dual.budgetRemainder(7n, 98n), 0n));
test('budget_remainder_05', () => assert.equal(dual.budgetRemainder(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 0n));
test('budget_remainder_06', () => assert.equal(dual.budgetRemainder(340282366920938463426481119284349108225n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 73786976294838206460n));
test('budget_remainder_07', () => assert.equal(dual.budgetRemainder(0n, 1n), null));
test('budget_remainder_08', () => assert.equal(dual.budgetRemainder(340282366920938463426481119284349108226n, 1n), null));
test('budget_remainder_09', () => assert.equal(dual.budgetRemainder(1n, -1n), null));
test('budget_remainder_10', () => assert.equal(dual.budgetRemainder(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));
test('residual_budget_01', () => assert.equal(dual.residualBudget(100n, 30n), 70n));
test('residual_budget_02', () => assert.equal(dual.residualBudget(20n, 30n), 0n));
test('residual_budget_03', () => assert.equal(dual.residualBudget(30n, 30n), 0n));
test('residual_budget_04', () => assert.equal(dual.residualBudget(0n, 0n), 0n));
test('residual_budget_05', () => assert.equal(dual.residualBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 0n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('residual_budget_06', () => assert.equal(dual.residualBudget(0n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 0n));
test('residual_budget_07', () => assert.equal(dual.residualBudget(-1n, 0n), null));
test('residual_budget_08', () => assert.equal(dual.residualBudget(0n, -1n), null));
test('residual_budget_09', () => assert.equal(dual.residualBudget(115792089237316195423570985008687907853269984665640564039457584007913129639936n, 0n), null));
test('residual_budget_10', () => assert.equal(dual.residualBudget(0n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));
test('add_quanta_01', () => assert.equal(dual.addQuanta(100n, 30n), 130n));
test('add_quanta_02', () => assert.equal(dual.addQuanta(0n, 0n), 0n));
test('add_quanta_03', () => assert.equal(dual.addQuanta(115792089237316195423570985008687907853269984665640564039457584007913129639934n, 1n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('add_quanta_04', () => assert.equal(dual.addQuanta(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 0n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('add_quanta_05', () => assert.equal(dual.addQuanta(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 1n), null));
test('add_quanta_06', () => assert.equal(dual.addQuanta(115792089237316195423570985008687907853269984665640564039457584007913129639934n, 2n), null));
test('add_quanta_07', () => assert.equal(dual.addQuanta(-1n, 1n), null));
test('add_quanta_08', () => assert.equal(dual.addQuanta(1n, -1n), null));
test('add_quanta_09', () => assert.equal(dual.addQuanta(115792089237316195423570985008687907853269984665640564039457584007913129639936n, 0n), null));
test('add_quanta_10', () => assert.equal(dual.addQuanta(0n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));
test('debit_budget_01', () => assert.equal(dual.debitBudget(100n, 30n, 70n), 100n));
test('debit_budget_02', () => assert.equal(dual.debitBudget(100n, 30n, 71n), null));
test('debit_budget_03', () => assert.equal(dual.debitBudget(100n, 30n, 0n), null));
test('debit_budget_04', () => assert.equal(dual.debitBudget(100n, 30n, -1n), null));
test('debit_budget_05', () => assert.equal(dual.debitBudget(20n, 30n, 1n), null));
test('debit_budget_06', () => assert.equal(dual.debitBudget(30n, 30n, 1n), null));
test('debit_budget_07', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 115792089237316195423570985008687907853269984665640564039457584007913129639934n, 1n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('debit_budget_08', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n, 1n), null));
test('debit_budget_09', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639936n, 0n, 1n), null));
test('debit_budget_10', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 0n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));
test('debit_budget_11', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, -1n, 1n), null));
test('debit_budget_12', () => assert.equal(dual.debitBudget(115792089237316195423570985008687907853269984665640564039457584007913129639935n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n, 1n), null));
test('full_required_lovelace_01', () => assert.equal(dual.fullRequiredLovelace(7n, 98n, 98n), 14n));
test('full_required_lovelace_02', () => assert.equal(dual.fullRequiredLovelace(7n, 100n, 100n), null));
test('full_required_lovelace_03', () => assert.equal(dual.fullRequiredLovelace(7n, 98n, 70n), null));
test('full_required_lovelace_04', () => assert.equal(dual.fullRequiredLovelace(7n, 0n, 0n), 0n));
test('full_required_lovelace_05', () => assert.equal(dual.fullRequiredLovelace(7n, 98n, 100n), 14n));
test('full_required_lovelace_06', () => assert.equal(dual.fullRequiredLovelace(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), 115792089237316195423570985008687907853269984665640564039457584007913129639935n));
test('full_required_lovelace_07', () => assert.equal(dual.fullRequiredLovelace(7n, -1n, 0n), null));
test('full_required_lovelace_08', () => assert.equal(dual.fullRequiredLovelace(7n, 0n, -1n), null));
test('full_required_lovelace_09', () => assert.equal(dual.fullRequiredLovelace(0n, 0n, 0n), null));
test('full_required_lovelace_10', () => assert.equal(dual.fullRequiredLovelace(340282366920938463426481119284349108226n, 0n, 0n), null));
test('full_required_lovelace_11', () => assert.equal(dual.fullRequiredLovelace(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n), null));
test('full_required_lovelace_12', () => assert.equal(dual.fullRequiredLovelace(1n, 115792089237316195423570985008687907853269984665640564039457584007913129639935n, 115792089237316195423570985008687907853269984665640564039457584007913129639936n), null));

test('no coerción desde Number, string u otros tipos en ningún argumento', () => {
  const calls = {deriveRate:[10n,3n,5n], recognize:[7n,14n], budgetCapacity:[7n,100n], budgetRemainder:[7n,100n], residualBudget:[100n,30n], addQuanta:[100n,30n], debitBudget:[100n,30n,7n], fullRequiredLovelace:[7n,98n,98n]};
  for (const [name,args] of Object.entries(calls)) for (let i=0;i<args.length;i++) {
    for (const bad of [1, 1.5, NaN, Infinity, '1', true, null, undefined, {}, [1n]]) {
      const copy = [...args]; copy[i] = bad;
      assert.equal(dual[name](...copy), null, `${name} arg ${i}`);
    }
  }
});

test('enumeración de razones: coprimalidad independiente por búsqueda de divisores', () => {
  let count=0;
  for(let Q=1n;Q<=32n;Q++) for(let p=1n;p<=32n;p++) for(let q=1n;q<=32n;q++) {
    let reduced=true;
    for(let i=2n;i<=p && i<=q;i++) if(p%i===0n && q%i===0n) { reduced=false; break; }
    const expected = reduced && Q%q===0n ? (p*Q)/q : null;
    assert.equal(dual.deriveRate(Q,p,q),expected); count++;
  }
  assert.equal(count,32768);
});

test('enumeración de capacidades por desigualdad original y residual euclídeo', () => {
  let count=0;
  for(let k=1n;k<=32n;k++) for(let b=0n;b<=128n;b++) {
    let l=0n; while(k*(l+1n)<=b) l++;
    assert.equal(dual.budgetCapacity(k,b),l);
    assert.equal(dual.budgetRemainder(k,b),b-k*l);
    assert.equal(dual.fullRequiredLovelace(k,b,b), k*l===b?l:null);
    count++;
  }
  assert.equal(count,4128);
});

test('fragmentación extrema sin pérdida, dentro de la cota por línea', () => {
  const k=dual.deriveRate(dual.MAX_U64,dual.MAX_U64,1n);
  const x=dual.MAX_U64-1n,y=1n;
  assert.equal(dual.recognize(k,x+y),dual.recognize(k,x)+dual.recognize(k,y));
  assert.ok(dual.recognize(k,x+y)<2n**192n);
});

test('reconocimiento histórico con tres tasas y límites revisados', () => {
  let H=0n;
  for(const k of [7n,9n,5n]) H=dual.addQuanta(H,dual.recognize(k,100n));
  assert.equal(H,2100n);
  assert.equal(dual.residualBudget(2000n,H),0n);
  assert.equal(dual.debitBudget(2000n,H,1n),null);
  assert.equal(dual.debitBudget(2200n,H,100n),2200n);
});

test('límite compartido proyectado una sola vez, no por compromiso', () => {
  const cap=dual.budgetCapacity(7n,100n);
  assert.equal(cap,14n);
  assert.equal(dual.debitBudget(100n,0n,dual.recognize(7n,cap)),98n);
  assert.equal(dual.debitBudget(100n,98n,dual.recognize(7n,1n)),null);
});
