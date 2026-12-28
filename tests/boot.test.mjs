import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS } from '../src/lib/assembly/data.js';
import { CHARGE, CODES, IGNITION, PHASES, ROUNDS, afterFault, ordersOf, release, signal } from '../src/lib/assembly/boot.js';

for (const { id, name } of MODELS) {
    test(`${name}: tres órdenes con textos en los dos idiomas y señales que crecen`, () => {
        const orders = ordersOf(id);
        assert.equal(new Set(orders.map((o) => o.id)).size, 3);
        for (const order of orders) for (const lang of ['es', 'en']) {
            assert.ok(order.name[lang] && order.clue[lang] && order.why[lang]);
            assert.equal(new Set(order.options.map((o) => o[lang])).size, 3, order.id);
        }
        assert.ok(ROUNDS[id][0] < ROUNDS[id][1]);
    });
}
test('la señal usa códigos válidos y nunca repite dos seguidos', () => {
    for (let n = 0; n < 200; n++) {
        const codes = signal(5);
        assert.equal(codes.length, 5);
        codes.forEach((c, i) => assert.ok(CODES[c] && c !== codes[i - 1]));
    }
});
test('la corriente solo vale dentro de la zona', () => assert.deepEqual([0, CHARGE.low - 0.01, CHARGE.low, CHARGE.high, CHARGE.high + 0.01, 1].map(release), ['low', 'low', 'good', 'good', 'over', 'over']));
test('un fallo en el arranque resta, pero no desguaza la unidad', () => assert.deepEqual([100, 8, 5, 3].map(afterFault), [95, 5, 5, 3]));
test('primero un ojo, luego el otro y después se levanta', () => assert.ok(0 < IGNITION.first && IGNITION.first < IGNITION.second && IGNITION.second < IGNITION.stand));
test('cada paso del arranque tiene nombre', () => PHASES.forEach((p) => assert.ok(p.name.es && p.name.en)));
