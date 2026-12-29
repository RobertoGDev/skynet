import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, STAGES, ZONES, coverOf, createMemory, createReveal, createSettle, meshOf } from '../src/lib/vision/body.js';

// Figura sintética de pie, de 200 x 300: rectángulos por zonas y los puntos de postura que importan
const W = 200, H = 300;
function figure({ cut = H, hidden = [] } = {}) {
    const data = new Float32Array(W * H);
    const box = (x0, y0, x1, y1) => { for (let y = y0; y < Math.min(y1, cut); y++) for (let x = x0; x < x1; x++) data[y * W + x] = 1; };
    box(85, 20, 115, 60); box(94, 60, 106, 70); box(70, 70, 130, 160); box(50, 72, 62, 150); box(138, 72, 150, 150); box(62, 72, 70, 84); box(130, 72, 138, 84); box(72, 160, 97, 280); box(103, 160, 128, 280); box(97, 160, 103, 170);
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
    const put = (i, x, y) => (points[i] = { x: x / W, y: y / H, visibility: hidden.includes(i) || y > cut ? 0.1 : 0.95 });
    [[0, 100, 42], [2, 106, 36], [5, 94, 36], [7, 113, 38], [8, 87, 38], [9, 104, 48], [10, 96, 48], [11, 134, 76], [12, 66, 76], [13, 144, 112], [14, 56, 112], [15, 144, 146], [16, 56, 146], [23, 115, 155], [24, 85, 155], [25, 115, 215], [26, 85, 215], [27, 115, 274], [28, 85, 274]].forEach((q) => put(...q));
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
const ORDER = ['shins', 'thighs', 'pelvis', 'sleeves', 'torso', 'head'];
test('cada parte aparece, parpadea dos veces y desaparece, de abajo arriba, sin dejar nada en pantalla', () => {
    assert.deepEqual(Object.keys(STAGES), ORDER);
    assert.deepEqual(Object.values(STAGES).flat().sort(), Object.keys(PARTS).sort());
    for (const ms of [16, 33, 170]) { // también en equipos lentos
        const reveal = createReveal(), order = [], times = {};
        let was = null, quiet = 0;
        for (let now = 0; now < 20000; now += ms) {
            const { stage, lit, began } = reveal(ORDER, () => true, now);
            if (began) order.push(began);
            if (lit && was !== stage) times[stage] = (times[stage] ?? 0) + 1;
            was = lit ? stage : null;
            quiet = lit ? 0 : quiet + ms;
        }
        assert.deepEqual(order, ORDER);
        assert.deepEqual(times, Object.fromEntries(ORDER.map((id) => [id, 3])));
        assert.ok(quiet > 8000);
    }
});
test('no aparece hasta estar bien definida, y espera su turno', () => {
    const reveal = createReveal(), order = [];
    let now = 0;
    const play = (visible, ready, ms) => { for (let t = 0; t < ms; t += 16) { const { began } = reveal(visible, (id) => ready.includes(id), (now += 16)); if (began) order.push(began); } };
    play(['torso', 'head'], ['head'], 2000);
    assert.deepEqual(order, []);
    play(['torso', 'head'], ['torso', 'head'], 3000);
    assert.deepEqual(order, ['torso', 'head']);
    play([], [], 1000); // un despiste no la repite
    play(['torso', 'head'], ['torso', 'head'], 2000);
    assert.equal(order.length, 2);
    play([], [], 3000); // si se va, a la vuelta se mide otra vez
    play(['head'], ['head'], 1000);
    assert.deepEqual(order, ['torso', 'head', 'head']);
});
test('bien definida: la misma forma en tres análisis, aunque la persona se mueva', () => {
    const settle = createSettle(), whole = meshOf(...figure());
    const moved = (dx, grow = 1) => ({ torso: whole.torso.map(({ a, b, on }) => ({ a: { x: a.x * grow + dx, y: a.y }, b: { x: b.x * grow + dx, y: b.y }, on })) });
    assert.equal(settle(moved(0), 0)('torso'), false);
    assert.equal(settle(moved(0.05), 100)('torso'), false);
    assert.equal(settle(moved(0.1), 200)('torso'), true);
    assert.equal(settle(moved(0, 1.6), 300)('torso'), false); // cambia de forma: vuelve a esperar
    assert.equal(settle(moved(0, 1.6), 300)('head'), false);
    for (let i = 0; i < 24; i++) settle(moved(0, 1 + (i % 2)), 400 + i * 100);
    assert.equal(settle(moved(0), 2900)('torso'), true); // no para quieto: no se espera más
});
test('de perfil, la malla cubre la cabeza entera', () => {
    const [points, mask] = figure();
    for (const [i, x] of [[0, 113], [2, 111], [5, 111], [7, 100], [8, 100], [9, 111], [10, 111]]) points[i] = { ...points[i], x: x / W };
    const row = meshOf(points, mask).head[4];
    assert.ok(Math.abs(span(row) - 30) <= 3, `cabeza ${span(row)}`);
});
test('el respaldo de la silla no cuenta como cabeza', () => {
    const [points, mask] = figure(), alone = meshOf(points, mask).head;
    for (let y = 4; y < 72; y++) mask.data.fill(1, y * W + 66, y * W + 134);
    const { head } = meshOf(points, mask);
    assert.ok(Math.abs(span(head[4]) - span(alone[4])) <= 8, `ancho ${span(head[4])}`);
    assert.ok(span(head[0]) < span(head[4]) * 0.8, `arriba ${span(head[0])}`);
    assert.ok(Math.min(head[0].a.y, head[0].b.y) * H > 10, `alto ${head[0].a.y * H}`);
});
test('el brazo pegado al cuerpo y el torso no se pisan', () => {
    const [points, mask] = figure();
    for (let y = 84; y < 150; y++) for (const [a, b] of [[62, 70], [130, 138]]) mask.data.fill(1, y * W + a, y * W + b);
    const mesh = meshOf(points, mask), torso = mesh.torso[5], arm = mesh.armL[5];
    const right = Math.max(torso.a.x, torso.b.x) * W, inner = Math.min(arm.a.x, arm.b.x) * W;
    assert.ok(right > 122 && right < 142, `torso ${right}`);
    assert.ok(Math.abs(right - inner) < 6, `torso ${right}, brazo ${inner}`);
});
test('las piernas juntas se reparten por el medio', () => {
    const [points, mask] = figure();
    for (let y = 160; y < 280; y++) mask.data.fill(1, y * W + 97, y * W + 103);
    const { shinL, shinR } = meshOf(points, mask), edge = (row, pick) => pick(row.a.x, row.b.x) * W;
    assert.ok(Math.abs(edge(shinL[4], Math.min) - 100) <= 2);
    assert.ok(Math.abs(edge(shinR[4], Math.max) - 100) <= 2);
});
