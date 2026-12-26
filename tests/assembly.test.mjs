import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELS, STAGES, grade, shuffle, stepsOf } from '../src/lib/assembly/data.js';

const glb = readFileSync(new URL('../public/models/endo.glb', import.meta.url));
const nodes = new Set(JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))).nodes.map((n) => n.name));

for (const model of MODELS) {
    test(`${model.name}: cada paso tiene piezas reales, textos y tres componentes distintos`, () => {
        const steps = stepsOf(model, true);
        assert.ok(stepsOf(model).every((s) => s.parts.every((p) => nodes.has(p))), 'sin modelo propio solo se piden piezas de serie');
        const used = steps.flatMap((s) => s.parts);
        assert.equal(new Set(used).size, used.length, 'una pieza no se monta dos veces');
        for (const step of steps) {
            assert.ok(STAGES.some((s) => s.id === step.stage));
            assert.ok(step.locks > 0);
            if (!step.extra) step.parts.forEach((p) => assert.ok(nodes.has(p), `falta la pieza ${p}`));
            assert.equal(step.view.length, 3);
            for (const lang of ['es', 'en']) {
                assert.equal(new Set(step.options.map((o) => o[lang])).size, 3, step.id);
                assert.ok(step.need[lang] && step.why[lang] && step.name[lang]);
            }
        }
    });
}
test('el orden de la bandeja conserva todos los componentes', () => assert.deepEqual(shuffle(3).sort(), [0, 1, 2]));
test('la nota depende de la integridad', () => assert.deepEqual([100, 85, 60, 10].map(grade), ['S', 'A', 'B', 'C']));
