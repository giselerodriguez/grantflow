// Sintéticos deterministas, en proceso separado para no cargar el heap del servidor.
import assert from 'node:assert/strict';
import {byteBoundary,operationBoundary} from '../../persistence-postgres/tests/limits-fixture.mjs';
import {importScenario,forkScenario,exportScenario} from '../../application/scenario-lab.mjs';
import {encodeCanonical,decodeCanonical} from '../../persistence-postgres/codec.mjs';
const b=byteBoundary().final,c=operationBoundary();
const s=importScenario(b.archive,b.archiveDigest);assert.equal(s.status,'Restored');
const f=forkScenario(s.scenario,{id:'f3-large-branch',label:'F3 large branch'});assert.equal(f.status,'Forked');const branch=exportScenario(f.scenario);assert.equal(branch.status,'Exported');
const clean=e=>({archive:e.archive,digest:e.archiveDigest,head:decodeCanonical(Buffer.from(e.archive)).body.head});
console.log(JSON.stringify({large:clean(b),branch:clean(branch),prior:clean(c.prior),append:encodeCanonical(c.last).toString(),finalHead:decodeCanonical(Buffer.from(c.final.archive)).body.head}));
