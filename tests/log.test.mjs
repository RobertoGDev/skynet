import test from 'node:test';
import assert from 'node:assert/strict';
import { createLog } from '../src/lib/vision/log.js';

test('el registro se teclea letra a letra, descansa y no pasa del máximo', () => {
    const log = createLog(3), sizes = [];
    let begun = 0, typing = 0, n = 0;
    for (let now = 0; now < 20000; now += 16) {
        const out = log.step(now, () => [`FILA ${n++}`, 'DATO 0000']);
        begun += out.begun > 0;
        typing += out.typing ? 16 : 0;
        sizes.push(out.rows.join('').length);
        assert.ok(out.rows.length <= 3);
    }
    assert.ok(begun >= 7 && begun <= 10, `bloques ${begun}`);
    assert.ok(typing < 6000, `tecleo ${typing}`); // la mayor parte del tiempo calla
    assert.ok(sizes.every((size, i) => !i || size <= sizes[i - 1] + 1));
});
test('un aviso pasa delante y con movimiento reducido sale entero', () => {
    const log = createLog(4);
    log.step(0, () => ['A']);
    log.push(['MEDICIÓN COMPLETA']);
    const seen = [];
    for (let now = 16; now < 1200; now += 16) seen.push(log.step(now, () => ['B'], true).rows.at(-1));
    assert.ok(seen.includes('MEDICIÓN COMPLETA'));
    assert.ok(!seen.includes('B') && !seen.includes('MEDICIÓN'));
});
