import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MODELS, STAGES, grade, shuffle, stepsOf } from '../src/lib/assembly/data.js';
import { approach, lift } from '../src/lib/assembly/approach.js';

const names = (path) => {
    const glb = readFileSync(new URL(path, import.meta.url));
    return new Set(JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))).nodes.map((n) => n.name));
};
const nodes = names('../public/models/endo.glb');
const STOCK = ['cpu', 'ram', 'cell', 'pump']; // lo único de serie en una unidad con piezas propias

for (const model of MODELS) {
    test(`${model.name}: cada paso tiene piezas reales, textos y tres componentes distintos`, () => {
        const steps = stepsOf(model, true);
        if (!model.own) assert.ok(stepsOf(model).every((s) => s.parts.every((p) => nodes.has(p))), 'sin modelo propio solo se piden piezas de serie');
        const used = steps.flatMap((s) => s.parts);
        assert.equal(new Set(used).size, used.length, 'una pieza no se monta dos veces');
        for (const step of steps) {
            assert.ok(STAGES.some((s) => s.id === step.stage));
            assert.ok(step.locks > 0);
            if (!step.extra && !model.own) step.parts.forEach((p) => assert.ok(nodes.has(p), `falta la pieza ${p}`));
            assert.equal(step.view.length, 3);
            for (const lang of ['es', 'en']) {
                assert.equal(new Set(step.options.map((o) => o[lang])).size, 3, step.id);
                assert.ok(step.need[lang] && step.why[lang] && step.name[lang]);
            }
        }
    });
}
for (const model of MODELS.filter((m) => m.own)) {
    // Los archivos tienen licencia propia y no van en el repositorio
    const file = `../modelos/${model.id}.glb`;
    test(`${model.name}: se montan todas sus piezas, y todas existen`, { skip: !existsSync(new URL(file, import.meta.url)) }, () => {
        const used = stepsOf(model).flatMap((s) => s.parts).filter((p) => !STOCK.includes(p));
        assert.deepEqual(used.sort(), [...names(file)].sort());
    });
}
test('el armazón solo aparece en las unidades que lo tienen', () => assert.deepEqual(MODELS.map((m) => stepsOf(m, true).some((s) => s.id === 'frame')), [false, true, true]));
test('el orden de la bandeja conserva todos los componentes', () => assert.deepEqual(shuffle(3).sort(), [0, 1, 2]));
test('la nota depende de la integridad', () => assert.deepEqual([100, 85, 60, 10].map(grade), ['S', 'A', 'B', 'C']));
test('la pieza llega por delante: ni bajo la mesa ni por detrás de la unidad', () => {
    for (const { view, id } of MODELS.flatMap((m) => stepsOf(m, true))) {
        for (const wide of [true, false]) {
            const { from, wait } = approach(view, 1, wide);
            for (const at of [from, wait]) {
                assert.ok(at[1] >= 0.2, `${id}: queda por debajo del hueco`);
                assert.ok(at[0] * view[0] + at[1] * view[1] + at[2] * view[2] > 0, `${id}: queda detrás del hueco`);
            }
        }
    }
});
test('al llegar al hueco, la pieza arrastrada ya no está elevada', () => assert.ok(lift([1e-6, 0, 0], [0, 1, 0], 1) < 1e-5));
