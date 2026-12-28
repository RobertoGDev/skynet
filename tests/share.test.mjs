import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cardOf, clock, linksOf, messageOf } from '../src/lib/share.js';

const RESULTS = [
    ['assembly', { id: 't800', name: 'T-800', seconds: 272, integrity: 95, grade: 'S' }], ['assembly', { id: 'tx', name: 'T-X', seconds: 61, integrity: 60, grade: 'B' }], ['assembly', { id: 't600', name: 'T-600', seconds: 61, integrity: 60, grade: 'B' }],
    ...['skynet', 'resistance'].flatMap((role) => [true, false].map((won) => ['hack', { role, won, seconds: 90, errors: 1 }])),
    ...[true, false].map((won) => ['rescue', { won, left: 130, units: 3 }]),
    ...[true, false].map((won) => ['war', { title: 'Exterminio', score: 2350, turn: 9, won }])
];
test('cada resultado llena la imagen en los dos idiomas y usa una cara que existe', () => {
    for (const [game, result] of RESULTS) for (const lang of ['es', 'en']) {
        const card = cardOf(game, result, lang);
        for (const key of ['title', 'value', 'label', 'detail', 'dare']) assert.ok(card[key] && !/undefined|NaN/.test(card[key]), `${game}.${key}`);
        assert.ok(existsSync(new URL(`../public/images/share/${card.face}.webp`, import.meta.url)), card.face);
    }
});
test('el tiempo se escribe en minutos y segundos', () => assert.deepEqual([0, 61, 272, 3725].map(clock), ['00:00', '01:01', '04:32', '62:05']));
test('la T-X es femenina', () => assert.equal(cardOf('assembly', RESULTS[1][1], 'es').title, 'He montado una T-X'));
test('los enlaces llevan el texto codificado y la dirección de la web', () => {
    const message = messageOf(cardOf(...RESULTS[0], 'es'));
    for (const [name, href] of linksOf(message)) {
        const url = new URL(href);
        assert.ok(decodeURIComponent(url.search).includes('https://skynet.robertog.dev'), name);
        if (name !== 'LinkedIn') assert.ok(url.searchParams.get('text').startsWith('He montado un T-800. Tiempo de montaje: 04:32.'), name);
    }
});
