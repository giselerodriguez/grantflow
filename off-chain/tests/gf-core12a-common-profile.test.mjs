import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import {grantGenesis,grantWire,sharedExpected} from '../conformance/common-profile-final-vector.mjs';
import {compareScenario} from '../conformance/common-profile-final-reference.mjs';
import {createFinancialConfigurator} from '../settlement-postgres/transition-port-v2.mjs';
test('12A conformidad: 8192 mandatos desde constitución y rechazo de 8193',()=>{const r=sp.openProject(grantGenesis(8192));assert.equal(r.status,'Applied',r.reason);assert.equal(sp.readAgreementRevisionPolicies(r.state).reduce((n,p)=>n+p.grants.length,0),8192);assert.equal(sp.openProject(grantGenesis(8193)).status,'Rejected');});
test('12A conformidad: puerto conserva 8192 mandatos y no trunca titulares',async()=>{const {config}=grantWire(8192);let calls=0;const port=createFinancialConfigurator({async query(sql,args){calls++;const c=JSON.parse(args[0]);assert.equal(c.revisionPolicies.reduce((n,p)=>n+p.grants.length,0),8192);assert.equal(c.revisionPolicies[0].requiredParties.length,512);return {rows:[{result:{status:'Configured'}}]};}});await port.configureTerms(config);assert.equal(calls,1);});
test('12A conformidad: trayectoria común, grupo indivisible, compromiso compartido, revocación y retorno',()=>assert.deepEqual(compareScenario(),sharedExpected));
