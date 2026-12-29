import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, ZONES, coverOf, createMemory, meshOf } from '../src/lib/vision/body.js';

// Figura sintética de pie, de 200 x 300: rectángulos por zonas y los puntos de postura que importan
const W = 200, H = 300;
function figure({ cut = H, hidden = [] } = {}) {
    const data = new Float32Array(W * H);
    const box = (x0, y0, x1, y1) => { for (let y = y0; y < Math.min(y1, cut); y++) for (let x = x0; x < x1; x++) data[y * W + x] = 1; };
    box(85, 20, 115, 60); box(94, 60, 106, 70); box(70, 70, 130, 160); box(50, 72, 62, 150); box(138, 72, 150, 150); box(62, 72, 70, 84); box(130, 72, 138, 84); box(72, 160, 97, 280); box(103, 160, 128, 280); box(97, 160, 103, 170);
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
    const put = (i, x, y) => (points[i] = { x: x / W, y: y / H, visibility: hidden.includes(i) || y > cut ? 0.1 : 0.95 });
    [[0, 100, 42], [2, 106, 36], [5, 94, 36], [9, 104, 48], [10, 96, 48], [11, 134, 76], [12, 66, 76], [13, 144, 112], [14, 56, 112], [15, 144, 146], [16, 56, 146], [23, 115, 155], [24, 85, 155], [25, 115, 215], [26, 85, 215], [27, 115, 274], [28, 85, 274]].forEach((q) => put(...q));
    return [points, { data, width: W, height: H }];
}
const kept = (mesh) => createMemory()(mesh, 0, 16);
const span = (row) => Math.abs(row.a.x - row.b.x) * W;

test('una persona entera se reparte en todas las zonas', () => {
    const mesh = meshOf(...figure());
    assert.deepEqual(Object.keys(mesh).sort(), Object.keys(PARTS).sort());
    for (const [id, rows] of Object.entries(mesh)) assert.equal(rows.length, PARTS[id].rows, id);
    const cover = coverOf(kept(mesh));
    for (const zone of ZONES) assert.ok(cover[zone] > 0.8, `${zone} ${cover[zone]}`);
});
test('la rejilla se ciñe a la silueta', () => {
    const mesh = meshOf(...figure());
    assert.ok(Math.abs(span(mesh.torso[5]) - 60) <= 4, `torso ${span(mesh.torso[5])}`);
    assert.ok(Math.abs(span(mesh.shinL[3]) - 25) <= 4, `pierna ${span(mesh.shinL[3])}`);
    assert.ok(Math.abs(span(mesh.foreL[3]) - 12) <= 3, `manga ${span(mesh.foreL[3])}`);
    assert.ok(Math.abs(span(mesh.head[3]) - 30) <= 4, `cabeza ${span(mesh.head[3])}`);
});
test('de busto solo salen las zonas que se ven', () => {
    const cover = coverOf(kept(meshOf(...figure({ cut: 110 }))));
    assert.ok(cover.head > 0.8 && cover.torso > 0 && cover.torso < 0.8);
    assert.equal(cover.legs, 0);
    assert.equal(cover.pelvis, 0);
});
test('sin hombros o sin silueta no hay rejilla', () => {
    assert.equal(meshOf(...figure({ hidden: [11, 12] })), null);
    const [points, mask] = figure();
    assert.equal(meshOf(points, { ...mask, data: new Float32Array(W * H) }), null);
});
// Reproduce a 60 cuadros por segundo una lista de análisis y cuenta cuántas veces se apaga cada parte
function run(meshes, each = 200) {
    const remember = createMemory(), cuts = {}, was = {};
    let now = 0, parts;
    for (const mesh of meshes) for (let t = 0; t < each; t += 16) {
        parts = remember(mesh, (now += 16), 16);
        for (const id of Object.keys(PARTS)) {
            const on = parts[id]?.rows.filter((row) => row.on).length ?? 0;
            if (on < (was[id] ?? 0)) cuts[id] = (cuts[id] ?? 0) + 1;
            was[id] = on;
        }
    }
    return { cuts, parts };
}
test('los fallos sueltos no hacen parpadear la malla', () => {
    const whole = meshOf(...figure()), holed = structuredClone(whole);
    holed.torso[4].on = holed.head[2].on = false;
    delete holed.foreL;
    const { cuts, parts } = run([whole, null, whole, holed, holed, whole, null, null, whole, holed]);
    assert.deepEqual(cuts, {});
    assert.equal(parts.torso.alpha, 1);
});
test('un punto dudoso no borra una parte que ya se veía', () => {
    const [points, mask] = figure(), first = meshOf(points, mask);
    points[13].visibility = 0.35;
    assert.equal(meshOf(points, mask).foreL, undefined);
    assert.ok(meshOf(points, mask, first).foreL);
});
test('si la persona se va, la malla se apaga', () => {
    const { parts } = run([meshOf(...figure()), ...Array(12).fill(null)]);
    assert.deepEqual(parts, {});
});
test('lo que deja de verse acompaña al cuerpo', () => {
    const whole = meshOf(...figure()), moved = structuredClone(whole);
    for (const rows of Object.values(moved)) for (const row of rows) { row.a.x += 0.1; row.b.x += 0.1; }
    delete moved.foreL;
    const { parts } = run([whole, moved, moved]);
    assert.ok(Math.abs(parts.foreL.rows[2].a.x - whole.foreL[2].a.x - 0.1) < 0.01);
});
test('mientras se vea su cara, la malla espera y la sigue', () => {
    const remember = createMemory(), whole = meshOf(...figure());
    let now = 0, parts;
    const play = (mesh, ms, info) => { for (let t = 0; t < ms; t += 16) parts = remember(mesh, (now += 16), 16, info); };
    play(whole, 500, { person: true, anchor: { x: 0.5, y: 0.2 } });
    play(null, 3000, { person: true, anchor: { x: 0.6, y: 0.2 } });
    assert.equal(parts.torso.alpha, 1);
    assert.ok(parts.torso.rows[4].on);
    assert.ok(Math.abs(parts.torso.rows[4].a.x - whole.torso[4].a.x - 0.1) < 0.01);
    play(null, 2000, {});
    assert.deepEqual(parts, {});
});
