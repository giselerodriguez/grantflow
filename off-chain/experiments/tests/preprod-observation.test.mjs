import assert from 'node:assert/strict';
import test from 'node:test';
import { pollObservation } from '../lib/preprod-observation.mjs';

function scenario({ responses = [], decisions = [], remaining = [], readError, reconciliationError, waitError } = {}) {
    const attempt = { polls: 0 };
    const events = [];
    let reads = 0;
    let reconciliations = 0;
    let checks = 0;
    const options = {
        attempt,
        readTransaction: async () => {
            events.push('read');
            if (readError) throw readError;
            return responses[reads++];
        },
        onTransaction: async transaction => {
            events.push(['reconcile', transaction]);
            if (reconciliationError) throw reconciliationError;
            return decisions[reconciliations++];
        },
        hasTimeRemaining: () => {
            events.push('deadline');
            return remaining[checks++] ?? false;
        },
        timeoutMessage: 'Observación pendiente; no reenviar',
        wait: async ms => {
            events.push(['wait', ms]);
            if (waitError) throw waitError;
        },
    };
    return { attempt, events, options };
}

test('observa y concilia en el primer intento sin esperar', async () => {
    const tx = { hash: 'public-test-hash' };
    const s = scenario({ responses: [tx], decisions: [true] });
    assert.equal(await pollObservation(s.options), undefined);
    assert.equal(s.attempt.polls, 1);
    assert.deepEqual(s.events, ['read', ['reconcile', tx]]);
});

test('espera indexación y después conciliación sin reenviar', async () => {
    const tx = { hash: 'public-test-hash' };
    const s = scenario({ responses: [null, tx, tx], decisions: [undefined, true], remaining: [true, true] });
    await pollObservation(s.options);
    assert.equal(s.attempt.polls, 3);
    assert.deepEqual(s.events, ['read', ['wait', 5000], 'deadline', 'read', ['reconcile', tx], ['wait', 5000], 'deadline', 'read', ['reconcile', tx]]);
});

test('primer intento incondicional incluso con plazo agotado', async () => {
    const s = scenario({ responses: [null] });
    await assert.rejects(pollObservation(s.options), { message: s.options.timeoutMessage });
    assert.equal(s.attempt.polls, 1);
    assert.deepEqual(s.events, ['read', ['wait', 5000], 'deadline']);
});

test('estado indexado no equivale a conciliación satisfactoria', async () => {
    const tx = { hash: 'public-test-hash' };
    const s = scenario({ responses: [tx], decisions: [false] });
    await assert.rejects(pollObservation(s.options), { message: s.options.timeoutMessage });
    assert.deepEqual(s.events, ['read', ['reconcile', tx], ['wait', 5000], 'deadline']);
});

test('sólo true explícito termina la observación', async () => {
    const tx = {};
    const s = scenario({ responses: [tx], decisions: [{ valid: true }] });
    await assert.rejects(pollObservation(s.options), { message: s.options.timeoutMessage });
});

test('propaga error de lectura sin reintento implícito', async () => {
    const error = new Error('provider failed');
    const s = scenario({ readError: error });
    await assert.rejects(pollObservation(s.options), e => e === error);
    assert.deepEqual(s.events, ['read']);
    assert.equal(s.attempt.polls, 1);
});

test('propaga rechazo de auditoría sin otra lectura', async () => {
    const error = new Error('invalid transaction');
    const tx = {};
    const s = scenario({ responses: [tx], reconciliationError: error });
    await assert.rejects(pollObservation(s.options), e => e === error);
    assert.deepEqual(s.events, ['read', ['reconcile', tx]]);
});

test('propaga fallo de espera sin consultar de nuevo', async () => {
    const error = new Error('wait failed');
    const s = scenario({ responses: [null], waitError: error });
    await assert.rejects(pollObservation(s.options), e => e === error);
    assert.deepEqual(s.events, ['read', ['wait', 5000]]);
});

test('observaciones concurrentes no comparten contador ni resultado', async () => {
    const tx = {};
    const first = scenario({ responses: [null, tx], decisions: [true], remaining: [true] });
    const second = scenario({ responses: [null] });
    const results = await Promise.allSettled([pollObservation(first.options), pollObservation(second.options)]);
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'rejected');
    assert.equal(first.attempt.polls, 2);
    assert.equal(second.attempt.polls, 1);
});
