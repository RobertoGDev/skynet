import test from 'node:test';
import assert from 'node:assert/strict';
import { believe, boxOf, createTrust, levelsOf } from '../src/lib/vision/trust.js';

const body = [[0.3, 0.4], [0.6, 0.4], [0.3, 0.5], [0.6, 0.5]].map(([x, y]) => ({ x, y, visibility: 0.9 }));
const here = { x: 0.25, y: 0.35, w: 0.4, h: 0.3 }, away = { x: 0, y: 0.8, w: 0.2, h: 0.2 };
const person = (score, box = here) => ({ label: 'person', score, box });
const none = { faces: [], things: [] };

test('un cuerpo que nadie más confirma no vale: los fogones no son una persona', () => {
    const trust = createTrust(), kitchen = { faces: [], things: [{ label: 'oven', score: 0.73, box: here }, { label: 'sink', score: 0.6, box: away }] };
    for (let now = 0; now < 9000; now += 100) assert.equal(trust(body, { ...kitchen, things: [...kitchen.things] }, now), false);
});
test('una cara o una persona clara en el mismo sitio lo confirman', () => {
    assert.ok(createTrust()(body, { faces: [{ box: { x: 0.4, y: 0.3, w: 0.1, h: 0.1 } }], things: [] }, 0));
    assert.ok(createTrust()(body, { faces: [], things: [person(0.6)] }, 0));
});
test('una persona en otro lado no confirma el cuerpo', () => {
    assert.equal(createTrust()(body, { faces: [{ box: { x: 0.9, y: 0.9, w: 0.05, h: 0.05 } }], things: [person(0.9, away)] }, 0), false);
});
test('una persona dudosa necesita dos análisis distintos', () => {
    const trust = createTrust(), once = { faces: [], things: [person(0.38)] };
    assert.equal(trust(body, once, 0), false);
    assert.equal(trust(body, once, 200), false); // el mismo análisis no cuenta dos veces
    assert.ok(trust(body, { faces: [], things: [person(0.38)] }, 700));
});
test('la confianza aguanta un despiste y luego caduca', () => {
    const trust = createTrust();
    trust(body, { faces: [], things: [person(0.8)] }, 0);
    assert.ok(trust(body, none, 3000));
    assert.equal(trust(body, none, 4500), false);
});
test('sin puntos visibles no hay cuerpo', () => {
    assert.equal(boxOf(body.map((p) => ({ ...p, visibility: 0.1 }))), null);
    assert.equal(createTrust()(undefined, none, 0), false);
});
test('los niveles aclaran una escena oscura y respetan una normal', () => {
    const scene = (from, to) => Uint8ClampedArray.from({ length: 400 }, (_, i) => from + ((to - from) * Math.floor(i / 4)) / 99);
    const dim = levelsOf(scene(10, 110)), normal = levelsOf(scene(0, 255));
    assert.ok(dim.high < 0.5 && dim.high - dim.low >= 0.35 - 1e-9);
    assert.ok(normal.low < 0.03 && normal.high > 0.94);
    const black = levelsOf(new Uint8ClampedArray(400));
    assert.ok(black.high - black.low >= 0.35 - 1e-9);
});
test('solo una máquina dudosa se rotula si se repite, nunca un humano ni otra cosa', () => {
    assert.ok(believe('oven', 0.62, 1));
    assert.equal(believe('oven', 0.44, 3, true), false);
    assert.ok(believe('oven', 0.44, 4, true));
    assert.equal(believe('surfboard', 0.44, 50), false);
    assert.equal(believe('person', 0.44, 50), false);
    assert.equal(believe('person', 0.8, 1), false);
    assert.ok(believe('person', 0.6, 2));
});
