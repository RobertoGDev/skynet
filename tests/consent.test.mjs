import assert from 'node:assert/strict';
import test from 'node:test';
import { cookieDomains, decode, encode, gaCookies, measurable } from '../src/lib/consent.js';

const YEAR = 365 * 24 * 3600 * 1000;

test('sin elección guardada, o con datos rotos, no hay permiso', () => {
    for (const saved of [null, undefined, '', 'yes', '{}', 'null', '{"choice":"si","at":1}', '{"choice":"yes"}']) assert.equal(decode(saved, 10), null);
});
test('la elección se recuerda un año y después se vuelve a preguntar', () => {
    assert.equal(decode(encode('yes', 1000), 2000), 'yes');
    assert.equal(decode(encode('no', 1000), 1000 + YEAR - 1), 'no');
    assert.equal(decode(encode('yes', 1000), 1000 + YEAR), null);
});
test('solo se borran las cookies de Analytics', () => {
    assert.deepEqual(gaCookies('_ga=GA1.1; next-auth.csrf-token=x; _ga_TXR29FFVN0=GS2; _gata=1; mi_ga=2'), ['_ga', '_ga_TXR29FFVN0']);
});
test('en local no se mide', () => {
    assert.equal(measurable('localhost'), false);
    assert.equal(measurable('127.0.0.1'), false);
    assert.equal(measurable('skynet.robertog.dev'), true);
});
test('el borrado alcanza también el dominio superior', () => {
    assert.deepEqual(cookieDomains('skynet.robertog.dev'), ['skynet.robertog.dev', 'robertog.dev']);
});
