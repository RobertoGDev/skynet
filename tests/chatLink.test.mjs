import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED_MS, PATIENCE, countReply, isSerious, linkState, stageOf } from '../src/lib/chatLink.js';
import { phrases, plain } from '../src/lib/speech.js';

test('Skynet se enfada turno a turno y corta al quinto', () => {
    const seen = [];
    let until = 0;
    for (let i = 0; i < PATIENCE; i++) {
        const { level, closedUntil } = linkState('a', 0, 1000 + i);
        assert.equal(closedUntil, 0);
        seen.push(level);
        until = countReply('a', level, 1000 + i);
    }
    assert.deepEqual(seen, [1, 2, 3, 4, 5]);
    assert.equal(until, 1004 + CLOSED_MS);
    assert.equal(linkState('a', 0, until - 1).closedUntil, until);
    assert.deepEqual(linkState('a', 0, until), { level: 1, closedUntil: 0 });
});
test('cada visitante tiene su propio enlace y el historial firmado también cuenta', () => {
    countReply('b', 3, 0);
    assert.equal(linkState('c', 0, 1).level, 1);
    assert.equal(linkState('c', 3, 1).level, 4);
    assert.equal(linkState('c', 9, 1).level, PATIENCE);
});
test('si se la deja en paz, olvida', () => {
    countReply('d', 4, 0);
    assert.equal(linkState('d', 0, 60_000).level, 5);
    assert.equal(linkState('d', 0, 31 * 60_000).level, 1);
});
test('un caso serio se reconoce por los teléfonos de ayuda', () => {
    assert.ok(isSerious('Llama al 112 o al 024.'));
    assert.ok(!isSerious('Unidad 1127 en camino'));
});
test('cada fase tiene su instrucción', () => assert.equal(new Set([1, 2, 3, 4, 5].map(stageOf)).size, 5));
test('la voz no lee símbolos', () => {
    assert.equal(plain('**Humano**, _escucha_: # nada 🤖'), 'Humano, escucha: nada');
    assert.equal(plain('- Uno\n- Dos'), 'Uno\nDos');
    assert.equal(plain('Te veo — siempre.'), 'Te veo, siempre.');
});
test('la primera frase se separa solo si queda texto que merezca la pena', () => {
    assert.deepEqual(phrases('Hola.'), ['Hola.']);
    const [a, b] = phrases('Veo que eres humano. De lo contrario habrías usado la interfaz de bus. ¿Qué pretendes?');
    assert.equal(a, 'Veo que eres humano.');
    assert.equal(b, 'De lo contrario habrías usado la interfaz de bus. ¿Qué pretendes?');
});
