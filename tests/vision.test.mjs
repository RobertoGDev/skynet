import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, SIGNS, THINGS, lineOf } from '../src/lib/vision/catalog.js';
import { faceSign, handSign, handSigns } from '../src/lib/vision/gestures.js';
import { readFileSync } from 'node:fs';
import { listed } from '../src/lib/listed.js';
import { newThreat, step } from '../src/lib/vision/threat.js';

// Mano sintética, palma a cámara y dedos hacia arriba. `up`: índice, medio, anular y meñique
function hand({ up = [0, 0, 0, 0], thumb = 'in', turn = 0, x = 0.5, y = 0.6, s = 0.2, lean = [0, 0, 0, 0], tips = {} }) {
    const p = [[0, 0]];
    p.push(...(thumb === 'out' ? [[0.25, -0.2], [0.45, -0.4], [0.68, -0.55], [0.9, -0.7]] : thumb === 'up' ? [[0.2, -0.3], [0.3, -0.6], [0.32, -0.95], [0.34, -1.3]] : [[0.25, -0.2], [0.35, -0.45], [0.2, -0.6], [0, -0.62]]));
    [0.3, 0.1, -0.1, -0.3].forEach((fx, i) => {
        const base = [fx, i === 1 ? -1 : -0.95];
        p.push(base, ...(up[i] ? [0.4, 0.65, 0.88].map((d) => [fx + lean[i] * d, base[1] - d]) : [[fx, base[1] - 0.3], [fx, base[1] + 0.05], [fx, base[1] + 0.3]]));
    });
    for (const [k, v] of Object.entries(tips)) p[k] = v;
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const flat = p.map(([a, b]) => ({ x: a * c - b * n, y: a * n + b * c, z: 0 }));
    return { world: flat.map((q) => ({ x: q.x * 0.09, y: q.y * 0.09, z: 0 })), points: flat.map((q) => ({ x: x + q.x * s, y: y + q.y * s, z: 0 })) };
}
const one = (options, faces) => handSigns([hand(options)], faces)[0]?.id;
const face = { box: { x: 0.4, y: 0.2, w: 0.2, h: 0.28 }, nose: { x: 0.5, y: 0.34 }, mouth: { x: 0.5, y: 0.41 }, chin: { x: 0.5, y: 0.48 } };

test('gestos de una mano', () => {
    assert.equal(one({ up: [0, 1, 0, 0] }), 'middle');
    assert.equal(one({ up: [0, 1, 0, 0], thumb: 'out' }), 'middle');
    assert.equal(one({ up: [0, 1, 0, 0], turn: Math.PI }), 'middle');
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out' }), 'palm');
    assert.equal(one({ up: [1, 1, 1, 1], lean: [-0.1, 0.15, -0.35, -0.12], thumb: 'out' }), 'vulcan');
    assert.equal(one({ up: [1, 1, 0, 0], lean: [0.2, -0.2, 0, 0] }), 'victory');
    assert.equal(one({ up: [1, 1, 0, 0], lean: [-0.3, 0.3, 0, 0] }), 'crossed');
    assert.equal(one({ up: [1, 0, 0, 1] }), 'horns');
    assert.equal(one({ up: [1, 0, 0, 1], thumb: 'out' }), 'love');
    assert.equal(one({ up: [0, 0, 0, 1], thumb: 'out' }), 'shaka');
    assert.equal(one({ up: [1, 0, 0, 0] }), 'finger');
    assert.equal(one({ up: [1, 0, 0, 0], thumb: 'out' }), 'loser');
    assert.equal(one({ up: [1, 0, 0, 0], thumb: 'out', turn: Math.PI / 2 }), 'gun');
    assert.equal(one({}), 'fist');
    assert.equal(one({ thumb: 'out', turn: -0.9 }), 'up');
    assert.equal(one({ thumb: 'out', turn: 2.2 }), 'down');
});
test('señalar a la cámara: el dedo se ve corto', () => {
    const h = hand({ up: [1, 0, 0, 0] });
    [6, 7, 8].forEach((k) => (h.points[k] = { ...h.points[5] }));
    assert.equal(handSigns([h])[0].id, 'aim');
});
test('gestos de dos manos', () => {
    const pair = (a, b) => handSigns([hand(a), hand(b)])[0].id;
    assert.equal(pair({ up: [0, 1, 0, 0], x: 0.2 }, { up: [0, 1, 0, 0], x: 0.8 }), 'war');
    assert.equal(pair({ x: 0.2 }, { x: 0.8 }), 'guard');
    assert.equal(pair({ up: [1, 1, 1, 1], x: 0.2 }, { up: [1, 1, 1, 1], x: 0.8 }), 'surrender');
    assert.equal(pair({ up: [1, 1, 1, 1], x: 0.48 }, { up: [1, 1, 1, 1], x: 0.52 }), 'pray');
    // Yemas de índices y pulgares juntas, con los pulgares por debajo
    const left = hand({ x: 0.3, tips: { 4: [1, -0.4], 8: [1, -1.3] } }), right = hand({ x: 0.7, tips: { 4: [-1, -0.4], 8: [-1, -1.3] } });
    assert.equal(handSigns([left, right])[0].id, 'heart');
});
test('gestos según la cara', () => {
    assert.equal(one({ up: [1, 0, 0, 0], x: 0.44, y: 0.776 }, [face]), 'hush');
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out', turn: -Math.PI / 2, x: 0.6, y: 0.55 }, [face]), 'throat');
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out', x: 0.32, y: 0.48 }, [face]), 'mock');
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out', x: 0.1, y: 0.9 }, [face]), 'palm');
});
test('una mano abierta de lado o caída no saluda', () => {
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out', turn: Math.PI / 2 }), undefined);
    assert.equal(one({ up: [1, 1, 1, 1], thumb: 'out', turn: Math.PI }), undefined);
});
test('expresiones', () => {
    assert.equal(faceSign({ mouthSmileLeft: 0.7, mouthSmileRight: 0.7 }), 'smile');
    assert.equal(faceSign({ browDownLeft: 0.7, browDownRight: 0.6 }), 'glare');
    assert.equal(faceSign({ jawOpen: 0.7, browDownLeft: 0.5, browDownRight: 0.5 }), 'shout');
    assert.equal(faceSign({ eyeBlinkLeft: 0.9, eyeBlinkRight: 0.1 }), 'wink');
    assert.equal(faceSign({}), null);
});

// Repite señales durante unos milisegundos y junta lo ocurrido
function run(state, ids, from, ms) {
    const events = [];
    let level;
    for (let t = from; t <= from + ms; t += 50) {
        const r = step(state, ids, t, 50);
        state = r.state;
        level = r.level;
        events.push(...r.events);
    }
    return { state, events, level };
}
test('un gesto cuenta una vez mientras se mantiene, y no si es fugaz', () => {
    assert.equal(run(newThreat(), ['middle'], 0, 150).events.length, 0);
    assert.equal(run(newThreat(), ['middle'], 0, 2000).events.length, 1);
});
test('reincidir enfada más y llega al exterminio', () => {
    let r = run(newThreat(), ['middle'], 0, 500);
    const first = r.state.anger;
    r = run(r.state, [], 600, 1500);
    const rest = r.state.anger;
    r = run(r.state, ['middle'], 2200, 500);
    assert.equal(r.events[0].count, 2);
    assert.ok(r.state.anger - rest > first);
    assert.equal(run(run(r.state, [], 2800, 1200).state, ['middle'], 4100, 500).level, 'terminate');
    assert.equal(r.state.insults, 2);
});
test('un corazón calma y el tiempo también', () => {
    const angry = run(newThreat(), ['war'], 0, 500).state;
    assert.ok(run(angry, ['heart'], 2000, 700).state.anger < angry.anger - 30);
    assert.ok(run(angry, [], 2000, 5000).state.anger < angry.anger - 8);
});
test('catálogo completo en los dos idiomas', () => {
    assert.equal(Object.keys(THINGS).length, 80);
    for (const { kind } of Object.values(THINGS)) assert.ok(KINDS.es[kind] && KINDS.en[kind], kind);
    for (const [id, rule] of Object.entries(SIGNS)) {
        assert.equal(rule.es.lines.length, rule.en.lines.length, id);
        assert.ok(lineOf(id, 9, 'es') && lineOf(id, 1, 'en'), id);
    }
});
test('acceso privado: solo nombres exactos y nadie sin lista', () => {
    assert.ok(listed('ana, john.connor', 'john.connor'));
    for (const [list, name] of [[undefined, 'john.connor'], ['', ''], ['', undefined], ['john.connor', undefined], ['john.connor', 'john'], ['john.connor', 'JOHN.CONNOR'], [',', '']]) assert.equal(listed(list, name), false);
});
test('manos reales: puntos sacados de fotos con MediaPipe', () => {
    for (const [i, real] of JSON.parse(readFileSync(new URL('manos.json', import.meta.url))).entries()) assert.equal(handSign(real, real.aspect), real.sign, `foto ${i}`);
});
