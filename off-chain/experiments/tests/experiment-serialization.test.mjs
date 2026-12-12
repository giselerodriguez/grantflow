import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  sha256Hex,
  utf8Hex,
  stringifyBigInts,
  stringifyBigIntReport,
  stringifyMapReport,
} from '../lib/experiment-serialization.mjs';

test('SHA-256 de bytes: vectores conocidos y entrada vacía', () => {
  assert.equal(sha256Hex(Buffer.from('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Hex(Buffer.alloc(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), sha256Hex(Buffer.from('abc')));
});

test('SHA-256 distingue bytes CRLF y LF y rechaza entradas no soportadas', () => {
  assert.notEqual(sha256Hex('a\r\n'), sha256Hex('a\n'));
  assert.throws(() => sha256Hex(123), TypeError);
});

test('UTF-8 conserva texto, dominio y bytes multibyte', () => {
  assert.equal(utf8Hex('GRANTFLOW/NEED/V1'), '4752414e54464c4f572f4e4545442f5631');
  assert.equal(utf8Hex('á💡'), 'c3a1f09f92a1');
  assert.equal(utf8Hex(''), '');
});

test('JSON compacto conserva orden e importes enteros exactos', () => {
  const value = { z: 9007199254740993n, a: [-1n, 0n, null], ignored: undefined };
  assert.equal(stringifyBigInts(value), '{"z":"9007199254740993","a":["-1","0",null]}');
  assert.equal(value.z, 9007199254740993n);
  assert.notEqual(stringifyBigInts({ a: 1, z: 2 }), stringifyBigInts({ z: 2, a: 1 }));
});

test('Informe sin conversión Map conserva exactamente indentación y LF final', () => {
  const value = { amount: 12n, map: new Map([['x', 1n]]) };
  assert.equal(stringifyBigIntReport(value), '{\n  "amount": "12",\n  "map": {}\n}\n');
  assert.equal(stringifyBigInts(value), '{"amount":"12","map":{}}');
});

test('Informe con Map convierte mapas anidados y BigInt sin mutar origen', () => {
  const map = new Map([[2n, new Map([['amount', 12n]])]]);
  assert.equal(stringifyMapReport(map), '{\n  "2": {\n    "amount": "12"\n  }\n}\n');
  assert.ok(map.get(2n) instanceof Map);
  assert.equal(map.get(2n).get('amount'), 12n);
});

test('Buffer, null y undefined conservan la semántica JSON anterior', () => {
  assert.equal(stringifyBigInts(Buffer.from([0, 255])), '{"type":"Buffer","data":[0,255]}');
  assert.equal(stringifyMapReport(null), 'null\n');
  assert.equal(stringifyBigIntReport(undefined), 'undefined\n');
  assert.equal(stringifyBigInts(undefined), undefined);
});

test('Los tres formatos propagan errores de referencias circulares', () => {
  const value = {};
  value.self = value;
  for (const serialize of [stringifyBigInts, stringifyBigIntReport, stringifyMapReport]) {
    assert.throws(() => serialize(value), TypeError);
  }
});
