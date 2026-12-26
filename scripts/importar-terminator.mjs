// Convierte las piezas OBJ del usuario en los GLB de la web: las endereza, las coloca, las
// aligera y les da acabado metálico. Uso: npm run terminator -- /mnt/e/Descargas/terminator
//   modelos/terminator.glb  figura montada
//   modelos/busto.glb       cabeza y hombros, para el acceso y los sustos
//   modelos/iconos.glb      cabeza y rifle ligeros, para los iconos del panel
//   modelos/piezas.glb      piezas sueltas para el juego de Montaje
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const from = process.argv[2];
if (!from) throw new Error('Indica la carpeta con los OBJ');
const CREDIT = 'T-800 Endoskeleton in Parts, de eldrdpre (CGTrader)';
const SCALE = 0.0371; // unidades del autor a las de la web (1 = 10 cm)
const LIFT = 18.2 - 65 * SCALE; // la coronilla queda a 1,82 m

/* ---------- Lectura ---------- */
const files = new Map();
function read(name) {
    if (files.has(name)) return files.get(name);
    const file = join(from, `${name}.OBJ`);
    if (!existsSync(file)) return null;
    const points = [], index = [];
    for (const line of readFileSync(file, 'latin1').split('\n')) {
        if (line.startsWith('v ')) points.push(...line.trim().split(/\s+/).slice(1, 4).map(Number));
        else if (line.startsWith('f ')) {
            const v = line.trim().split(/\s+/).slice(1).map((s) => parseInt(s, 10) - 1);
            for (let i = 1; i < v.length - 1; i++) index.push(v[0], v[i], v[i + 1]);
        }
    }
    const mesh = { points: Float32Array.from(points), index: Uint32Array.from(index) };
    mesh.label = components(mesh);
    files.set(name, mesh);
    return mesh;
}
// Islas de la malla, de mayor a menor. Las de menos de 200 triángulos son restos sueltos.
function components({ points, index }) {
    const up = Uint32Array.from({ length: points.length / 3 }, (_, i) => i);
    const root = (i) => {
        while (up[i] !== i) i = up[i] = up[up[i]];
        return i;
    };
    for (let i = 0; i < index.length; i += 3) {
        up[root(index[i])] = root(index[i + 1]);
        up[root(index[i + 1])] = root(index[i + 2]);
    }
    const size = new Map();
    for (let i = 0; i < index.length; i += 3) size.set(root(index[i]), (size.get(root(index[i])) ?? 0) + 1);
    const order = [...size].filter(([, n]) => n > 200).sort((a, b) => b[1] - a[1]).map(([id]) => id);
    return (vertex) => order.indexOf(root(vertex));
}

/* ---------- Colocación ---------- */
const turn = (...steps) => steps.reduce((m, [axis, degrees]) => new THREE.Matrix4()[`makeRotation${axis}`](THREE.MathUtils.degToRad(degrees)).multiply(m), new THREE.Matrix4());
const axes = (...rows) => new THREE.Matrix4().set(...rows[0], 0, ...rows[1], 0, ...rows[2], 0, 0, 0, 0, 1);
// `pin` es un punto del archivo ya girado, o el centro de su extremo superior
function place(name, rotation, pin, at, keep) {
    const mesh = read(name);
    if (!mesh) return null;
    const p = new THREE.Vector3(), moved = new Float32Array(mesh.points.length);
    for (let i = 0; i < moved.length; i += 3) p.fromArray(mesh.points, i).applyMatrix4(rotation).toArray(moved, i);
    const used = [];
    for (let i = 0; i < mesh.index.length; i += 3) if (mesh.label(mesh.index[i]) >= 0) used.push(mesh.index[i], mesh.index[i + 1], mesh.index[i + 2]);
    if (typeof pin === 'number') {
        const box = new THREE.Box3();
        let top = -Infinity;
        used.forEach((v) => (top = Math.max(top, moved[v * 3 + 1])));
        used.forEach((v) => moved[v * 3 + 1] > top - pin && box.expandByPoint(p.fromArray(moved, v * 3)));
        box.getCenter(p);
        pin = [p.x, top, p.z];
    }
    for (let i = 0; i < moved.length; i++) moved[i] += at[i % 3] - pin[i % 3];
    if (!keep) return { points: moved, index: Uint32Array.from(used) };
    const kept = [];
    for (let i = 0; i < used.length; i += 3) {
        const [a, b, c] = [used[i] * 3, used[i + 1] * 3, used[i + 2] * 3];
        const mid = [0, 1, 2].map((k) => (moved[a + k] + moved[b + k] + moved[c + k]) / 3);
        if (keep(mid, mesh.label(used[i]))) kept.push(used[i], used[i + 1], used[i + 2]);
    }
    return { points: moved, index: Uint32Array.from(kept) };
}
function join3(list) {
    const parts = list.filter(Boolean);
    if (!parts.length) return null;
    const points = new Float32Array(parts.reduce((n, m) => n + m.points.length, 0)), index = [];
    let base = 0;
    for (const m of parts) {
        points.set(m.points, base * 3);
        m.index.forEach((v) => index.push(v + base));
        base += m.points.length / 3;
    }
    return { points, index: Uint32Array.from(index) };
}

const flip = (mesh) => mesh && { points: mesh.points.map((v, i) => (i % 3 ? v : -v)), index: mesh.index.map((_, i, all) => all[i - (i % 3) + [0, 2, 1][i % 3]]) }; // espejo izquierda-derecha
const shift = (mesh, d) => mesh && { ...mesh, points: mesh.points.map((v, i) => v + d[i % 3]) };
const only = (...labels) => (_, label) => labels.includes(label);

/* ---------- Cortes exactos ---------- */
// Parte la malla por la superficie f = 0: cada triángulo atravesado se divide justo en el corte.
// Devuelve el lado f < 0, el otro y las aristas del borde.
function split(mesh, f) {
    const points = Array.from(mesh.points), value = [];
    const at = (v) => (value[v] ??= f(points[v * 3], points[v * 3 + 1], points[v * 3 + 2]) || 1e-9);
    const cuts = new Map(), inside = [], outside = [], edge = [];
    const cut = (a, b) => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (!cuts.has(key)) {
            let lo = 0, hi = 1;
            const p = (t) => [0, 1, 2].map((k) => points[a * 3 + k] + (points[b * 3 + k] - points[a * 3 + k]) * t);
            for (let i = 0; i < 14; i++) (f(...p((lo + hi) / 2)) < 0 === at(a) < 0 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2));
            cuts.set(key, points.push(...p((lo + hi) / 2)) / 3 - 1);
            value[points.length / 3 - 1] = 1e-9;
        }
        return cuts.get(key);
    };
    for (let i = 0; i < mesh.index.length; i += 3) {
        const t = [mesh.index[i], mesh.index[i + 1], mesh.index[i + 2]];
        const low = t.filter((v) => at(v) < 0).length;
        if (low === 0 || low === 3) {
            (low ? inside : outside).push(...t);
            continue;
        }
        const k = t.findIndex((v) => at(v) < 0 === (low === 1)); // vértice que queda solo
        const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], ab = cut(a, b), ac = cut(a, c);
        const [alone, pair] = low === 1 ? [inside, outside] : [outside, inside];
        alone.push(a, ab, ac);
        pair.push(ab, b, c, ab, c, ac);
        edge.push(low === 1 ? [ab, ac] : [ac, ab]);
    }
    const all = Float32Array.from(points);
    return { inside: { points: all, index: Uint32Array.from(inside) }, outside: { points: all, index: Uint32Array.from(outside) }, edge };
}
// Se queda solo con la capa exterior: las islas cuyo centro pasa de `limit` en el eje dado
function outer(cut, axis, limit) {
    const { points, index } = cut.inside, root = new Map();
    const find = (v) => {
        let r = v;
        while (root.has(r) && root.get(r) !== r) r = root.get(r);
        root.set(v, r);
        return r;
    };
    for (let i = 0; i < index.length; i += 3) {
        const a = find(index[i]);
        root.set(find(index[i + 1]), a);
        root.set(find(index[i + 2]), find(a));
    }
    const sum = new Map();
    index.forEach((v) => {
        const s = sum.get(find(v)) ?? sum.set(find(v), [0, 0]).get(find(v));
        s[0] += points[v * 3 + axis];
        s[1]++;
    });
    const good = (v) => {
        const s = sum.get(find(v));
        return s && s[0] / s[1] > limit;
    };
    const keep = [], back = Array.from(cut.outside.index);
    for (let i = 0; i < index.length; i += 3) (good(index[i]) ? keep : back).push(index[i], index[i + 1], index[i + 2]);
    return { inside: { points, index: Uint32Array.from(keep) }, outside: { points, index: Uint32Array.from(back) }, edge: cut.edge.filter(([a]) => good(a)) };
}
// Chapa con grosor: cara, dorso y canto
function thick({ inside, edge }, depth) {
    const n = inside.points.length, back = inside.points.map((v, i) => v + depth[i % 3]), index = Array.from(inside.index), m = n / 3;
    for (let i = 0; i < inside.index.length; i += 3) index.push(inside.index[i] + m, inside.index[i + 2] + m, inside.index[i + 1] + m);
    edge.forEach(([a, b]) => index.push(a, a + m, b, b, a + m, b + m));
    const points = new Float32Array(n * 2);
    points.set(inside.points);
    points.set(back, n);
    return { points, index: Uint32Array.from(index) };
}
// Hueco donde encaja la chapa: paredes y fondo
function socket({ inside, outside, edge }, depth) {
    const m = outside.points.length / 3, points = new Float32Array(m * 6), index = Array.from(outside.index);
    points.set(outside.points);
    points.set(outside.points.map((v, i) => v + depth[i % 3]), m * 3);
    inside.index.forEach((v) => index.push(v + m));
    edge.forEach(([a, b]) => index.push(a, a + m, b, b, a + m, b + m));
    return { points, index: Uint32Array.from(index) };
}
// Distancia con signo a un polígono (negativa dentro), con las esquinas algo redondeadas
const polygon = (corners, round = 0.8) => (u, v) => {
    let d = Infinity, inside = false;
    corners.forEach(([x1, y1], i) => {
        const [x2, y2] = corners[(i + 1) % corners.length], ex = x2 - x1, ey = y2 - y1;
        const t = Math.max(0, Math.min(1, ((u - x1) * ex + (v - y1) * ey) / (ex * ex + ey * ey)));
        d = Math.min(d, Math.hypot(u - x1 - ex * t, v - y1 - ey * t));
        if (y1 > v !== y2 > v && u < (ex * (v - y1)) / ey + x1) inside = !inside;
    });
    return (inside ? -d : d) - round;
};

/* ---------- Piezas generadas ---------- */
const solid = (geo, matrix) => {
    const g = matrix ? geo.applyMatrix4(matrix) : geo;
    return { points: Float32Array.from(g.attributes.position.array), index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i) };
};
// Tubo corrugado que pasa por los puntos dados, con un manguito en cada extremo
function hose(list, radius, ribbed = true) {
    const curve = new THREE.CatmullRomCurve3(list.map((p) => new THREE.Vector3(...p)));
    const long = curve.getLength(), rings = Math.round(long / (ribbed ? 0.55 : 2)), geo = new THREE.TubeGeometry(curve, rings, radius, 12);
    if (ribbed) {
        const p = geo.attributes.position, mid = new THREE.Vector3(), v = new THREE.Vector3();
        for (let i = 0; i <= rings; i++) {
            curve.getPointAt(i / rings, mid);
            for (let j = 0; j <= 12; j++) v.fromBufferAttribute(p, i * 13 + j).sub(mid).multiplyScalar(i % 2 ? 1.12 : 0.86).add(mid).toArray(p.array, (i * 13 + j) * 3);
        }
    }
    const ends = [0, 1].map((t) => {
        const sleeve = new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, radius * 3.2, 14);
        const turnTo = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(t));
        return solid(sleeve, new THREE.Matrix4().compose(curve.getPointAt(t), turnTo, new THREE.Vector3(1, 1, 1)));
    });
    return join3([solid(geo), ...ends]);
}
// Lleva una pieza alargada (pistón) de un anclaje a otro
function strut(name, a, b, { labels, girth = 1, turned = false } = {}) {
    const mesh = place(name, new THREE.Matrix4(), [0, 0, 0], [0, 0, 0], labels && only(...labels));
    if (!mesh) return null;
    const p = new THREE.Vector3(), used = [...new Set(mesh.index)].map((v) => p.fromArray(mesh.points, v * 3).clone());
    // Los dos puntos más separados marcan el eje
    const far = (o) => used.reduce((m, v) => (v.distanceToSquared(o) > m.distanceToSquared(o) ? v : m), used[0]);
    let one = far(used[0]), two = far(one);
    if (turned) [one, two] = [two, one];
    const from3 = new THREE.Vector3(...a), to3 = new THREE.Vector3(...b), axis = two.clone().sub(one), way = to3.clone().sub(from3);
    const stretch = way.length() / axis.length();
    const spin = new THREE.Quaternion().setFromUnitVectors(axis.clone().normalize(), way.clone().normalize());
    axis.normalize();
    const points = mesh.points.slice();
    for (let i = 0; i < points.length; i += 3) {
        p.fromArray(points, i).sub(one);
        const along = p.dot(axis);
        p.addScaledVector(axis, -along).multiplyScalar(girth).addScaledVector(axis, along * stretch).applyQuaternion(spin).add(from3).toArray(points, i);
    }
    return { points, index: mesh.index };
}

/* ---------- Cabeza ---------- */
const HEAD = axes([0, 0, 1], [0, -1, 0], [1, 0, 0]); // venía boca abajo
// Encaja el cuello sobre la columna: mismo eje y sin hueco. Los cortes se miden con la
// cabeza sin desplazar.
const SEAT = [-0.3, -3.5, 1.6];
const seat = (mesh) => shift(mesh, SEAT);
const head = (keep) => place('head', HEAD, [191.9, -3.1, -12], [0, 0, -2], keep);
const bone = head(only(0));
const jawLine = (x, y, z) => z < 2.6 ? 5 : y - (z < 18.6 ? 26.6 : z > 20.5 ? 15.7 : 26.6 - ((z - 18.6) / 1.9) * 10.9);
const temple = polygon([[-5.4, 43.2], [0.6, 52], [11, 53.6], [16.8, 50], [17.8, 44], [16.2, 39.2], [8, 37.8], [0.4, 38]]);
const PLATE_X = 13;
const lid = polygon([[-0.4, 7.2], [11, 7.2], [11, -8.4], [9, -8.4], [9, -15.2], [-0.4, -15.2]], 0.3);
const cutJaw = split(bone, jawLine);
const cutPlate = outer(split(cutJaw.outside, (x, y, z) => (x > 9 ? temple(z, y) : 5)), 0, PLATE_X);
const plateHole = socket(cutPlate, [-2.6, 0, 0]);
const cutHatch = outer(split(plateHole, (x, y, z) => (y > 52 && y < 70 ? lid(x, z) : 5)), 1, 60);
const jaw = cutJaw.inside, plate = thick(cutPlate, [-1.6, 0, 0]), hatch = thick(cutHatch, [0, -1.5, 0]);
const skull = join3([socket(cutHatch, [0, -2.6, 0]), head(only(4, 5))]);

// Ojos: esfera metálica entera con la óptica roja hundida en un iris de acero
const EYES = { L: [8.3, 35.9, 24.4], R: [-8.1, 36.1, 24.4] };
const eyeball = (side) => {
    const forward = turn(['X', 90]).setPosition(...EYES[side]);
    const open = Math.asin(2.05 / 4.1), shell = new THREE.SphereGeometry(4.1, 48, 32, 0, Math.PI * 2, open, Math.PI - open);
    const deep = 4.1 * Math.cos(open);
    const well = new THREE.CylinderGeometry(2.05, 1.8, 1.1, 40, 1, true).translate(0, deep - 0.55, 0);
    const rim = new THREE.TorusGeometry(2.1, 0.26, 12, 48).rotateX(Math.PI / 2).translate(0, deep, 0);
    const seam = new THREE.TorusGeometry(3.42, 0.09, 8, 56).rotateX(Math.PI / 2).translate(0, 2.32, 0);
    return join3([shell, well, rim, seam].map((g) => solid(g, forward)));
};
const optic = (side) => {
    const forward = turn(['X', 90]).setPosition(...EYES[side]), deep = 4.1 * Math.cos(Math.asin(0.5));
    return solid(new THREE.SphereGeometry(2.7, 40, 14, 0, Math.PI * 2, 0, Math.asin(1.95 / 2.7)).translate(0, deep - 2.75, 0), forward);
};

/* ---------- Torso ---------- */
const torax = () => place('torax', axes([-1, 0, 0], [0, -1, 0], [0, 0, 1]), [4, 27.9, 190], [0, -6, 4]);
const spine = () => place('spine', turn(['Y', -38.1], ['Z', -6], ['X', -1.7]), 6, [0.7, 1, -0.9]);
const shoulders = (side) => join3(side > 0
    ? [place('omoplatoA', turn(['Y', 180]), [7.4, 2, -188], [48, -18, -22]), place('hombroA', turn(['Y', -90]), [-191.5, -65.7, -4], [48, -22, -14])]
    : [place('omoplatoB', turn(['Y', 0]), [-7.4, 2, 204], [-48, -18, -22]), place('hombroB', turn(['Y', 90]), [188, -72, 5.5], [-48, -22, -14])]);

/* ---------- Brazos: cuelgan con el codo algo doblado ---------- */
const SHOULDER = { x: 48.3, y: -66, z: -15.3 };
const ELBOW = [SHOULDER.x, SHOULDER.y - 87, SHOULDER.z];
const BEND = -14;
const upper = (side) => side > 0
    ? place('armApB', turn(['Y', -90]), [-202.8, 106.3, -1], [SHOULDER.x, SHOULDER.y, SHOULDER.z])
    : place('armBpB', turn(['Y', 90]), [287.5, 23.5, 68.5], [-SHOULDER.x, SHOULDER.y, SHOULDER.z]);
const lower = (side) => {
    const [file, rotation, center] = side > 0 ? ['armApA', turn(['X', 180]), [-1.3, 13.6, 191.6]] : ['armBpA', turn(['Z', 180]), [-67.6, -67.2, 253.6]];
    const pin = new THREE.Vector3(...center).applyMatrix4(rotation);
    const straight = place(file, rotation, pin.toArray(), [0, 5, 0]);
    if (!straight) return null;
    const bend = turn(['X', BEND]).setPosition(side * ELBOW[0], ELBOW[1], ELBOW[2]), p = new THREE.Vector3();
    for (let i = 0; i < straight.points.length; i += 3) p.fromArray(straight.points, i).applyMatrix4(bend).toArray(straight.points, i);
    // La muñeca separa la mano del antebrazo
    const wrist = new THREE.Vector3(0, -64, 0).applyMatrix4(bend), normal = new THREE.Vector3(0, 1, 0).transformDirection(bend);
    return split(straight, (x, y, z) => -(p.set(x, y, z).sub(wrist).dot(normal)));
};
const armL = lower(1), armR = lower(-1);

/* ---------- Piernas: la derecha es del autor; la izquierda, su espejo ---------- */
const HIP = [-27, -172, 0];
const thigh = () => place('femur1', new THREE.Matrix4(), 30, HIP);
const KNEE = [-27, -172 - 105, -9.7];
const leg = (keep) => place('piernaA', new THREE.Matrix4(), [-3.2, -55.6, 206.8], KNEE, keep);
const isPin = (m, label) => label !== 0 && m[1] > KNEE[1] - 20; // disco y eje de la rodilla
const knee = () => leg(isPin);
const shin = () => leg(only(0));
const foot = () => leg((m, label) => label !== 0 && !isPin(m, label));
const pelvis = () => place('pelvis', turn(['X', 25]), 8, [0, -116, 0]);
const pair = (mesh) => join3([mesh, flip(mesh)]);

/* ---------- Pistones y cables ---------- */
const hipPistons = () => pair(join3([
    strut('amortiguadorBx2', [-12, -168, 14], [-17, -262, 0], { girth: 1.15 }),
    strut('amortiguadorAx2', [-10, -164, -16], [-17, -254, -12], { girth: 1.05 })
]));
const chestPistons = () => join3([
    strut('tensorA', [6, -62, 12], [40, -22, -4], { girth: 0.55 }),
    strut('tensorB', [-6, -62, 12], [-40, -22, -4], { girth: 0.55 })
]);
const waistPistons = () => pair(join3([
    strut('amortiguadorAx2', [-22, -80, -20], [-30, -143, -2]),
    strut('amortiguadorCx2', [-13, -72, 26], [-24, -140, 18])
]));
const cables = () => pair(join3([
    hose([[-17, 24, -2], [-19, 8, -12], [-15, -8, -20], [-20, -24, -26]], 1.5),
    hose([[-9, -40, -14], [-17, -66, -16], [-20, -98, -12], [-14, -124, -16]], 2.1),
    hose([[-10, -34, 14], [-15, -60, 24], [-17, -92, 22], [-12, -118, 16]], 1.7),
    hose([[-24, -14, 10], [-36, -10, 8], [-46, -20, 2], [-54, -50, -6], [-55, -84, -12]], 1.4)
]));

/* ---------- Aligerado y escritura ---------- */
await MeshoptSimplifier.ready;
const STEEL = { name: 'acero', color: [0.6, 0.64, 0.66], rough: 0.24 };
const DARK = { name: 'acero oscuro', color: [0.3, 0.33, 0.35], rough: 0.36 };
const EYE = { name: 'optica', color: [0.2, 0, 0.001], rough: 0.35, glow: [0.799, 0, 0.0033] };

function geometry(mesh, budget) {
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mesh.points, 3)).setIndex(new THREE.BufferAttribute(mesh.index, 1));
    geo = mergeVertices(geo, 1e-3);
    const index = Uint32Array.from(geo.index.array);
    if (budget && index.length > budget * 3) geo.setIndex(new THREE.BufferAttribute(MeshoptSimplifier.simplify(index, geo.attributes.position.array, 3, budget * 3, 0.02, ['LockBorder'])[0], 1));
    geo = mergeVertices(toCreasedNormals(geo, 0.6), 1e-3);
    return geo.scale(SCALE, SCALE, SCALE).translate(0, LIFT, 0);
}
function write(file, parts) {
    const gltf = { asset: { version: '2.0', copyright: CREDIT }, scene: 0, scenes: [{ nodes: [], extras: { colocado: true } }], nodes: [], meshes: [], accessors: [], bufferViews: [], materials: [], buffers: [{}], extensionsUsed: ['KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired: ['KHR_mesh_quantization'] };
    const chunks = [], looks = [];
    let size = 0, total = 0;
    const view = (array, target, stride) => {
        const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
        const pad = Buffer.alloc((4 - (data.length % 4)) % 4);
        gltf.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length, target, ...(stride && { byteStride: stride }) });
        chunks.push(data, pad);
        size += data.length + pad.length;
        return gltf.bufferViews.length - 1;
    };
    // Cada pieza es una malla con su acabado, o una lista de [malla, acabado]
    for (const [name, content, finish, limit] of parts) {
        const layers = (Array.isArray(content) ? content : [[content, finish, limit]]).filter(([mesh]) => mesh?.index.length);
        if (!layers.length) {
            console.log('falta', name);
            continue;
        }
        const shapes = layers.map(([mesh, look, budget]) => [geometry(mesh, budget), look]);
        const box = new THREE.Box3();
        shapes.forEach(([geo]) => (geo.computeBoundingBox(), box.union(geo.boundingBox)));
        const mid = box.getCenter(new THREE.Vector3());
        const reach = Math.max(...box.getSize(new THREE.Vector3()).toArray()) / 2;
        const primitives = shapes.map(([geo, look]) => {
            if (!looks.includes(look)) {
                looks.push(look);
                gltf.materials.push({ name: look.name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...look.color, 1], metallicFactor: look.glow || look === HOSE ? 0 : 1, roughnessFactor: look.rough }, ...(look.glow && { emissiveFactor: look.glow, extensions: { KHR_materials_emissive_strength: { emissiveStrength: 1.6 } } }) });
            }
            geo.translate(-mid.x, -mid.y, -mid.z);
            const count = geo.attributes.position.count, normals = new Int8Array(count * 4), places = new Int16Array(count * 4), index = (count < 65536 ? Uint16Array : Uint32Array).from(geo.index.array);
            const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
                const v = (places[i * 4 + k] = Math.round((geo.attributes.position.array[i * 3 + k] / reach) * 32767));
                min[k] = Math.min(min[k], v);
                max[k] = Math.max(max[k], v);
            }
            for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round(geo.attributes.normal.array[i * 3 + k] * 127);
            const add = (a) => gltf.accessors.push(a) - 1;
            const position = add({ bufferView: view(places, 34962, 8), componentType: 5122, normalized: true, count, type: 'VEC3', min, max });
            const normal = add({ bufferView: view(normals, 34962, 4), componentType: 5120, normalized: true, count, type: 'VEC3' });
            const indices = add({ bufferView: view(index, 34963), componentType: count < 65536 ? 5123 : 5125, count: index.length, type: 'SCALAR' });
            total += index.length / 3;
            return { attributes: { POSITION: position, NORMAL: normal }, indices, material: looks.indexOf(look) };
        });
        gltf.meshes.push({ name, primitives });
        gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh: gltf.meshes.length - 1, translation: mid.toArray(), scale: [reach, reach, reach] }) - 1);
        console.log(name.padEnd(12), box.min.toArray().map((v) => v.toFixed(2)).join(' '), '/', box.max.toArray().map((v) => v.toFixed(2)).join(' '));
    }
    gltf.buffers[0].byteLength = size;
    let json = Buffer.from(JSON.stringify(gltf));
    json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
    const start = Buffer.alloc(20), bin = Buffer.alloc(8);
    [0x46546c67, 2, 28 + json.length + size, json.length, 0x4e4f534a].forEach((v, i) => start.writeUInt32LE(v, i * 4));
    [size, 0x004e4942].forEach((v, i) => bin.writeUInt32LE(v, i * 4));
    writeFileSync(file, Buffer.concat([start, json, bin, ...chunks]));
    console.log(file, Math.round((28 + json.length + size) / 1024), 'KB,', total, 'triángulos\n');
}

mkdirSync('modelos', { recursive: true });
const HOSE = { name: 'cable', color: [0.05, 0.055, 0.06], rough: 0.5 };
const CHROME = { name: 'cromo', color: [0.78, 0.8, 0.82], rough: 0.12 };
const side = (name, make, look, budget) => [[`${name}R`, make, look, budget], [`${name}L`, flip(make), look, budget]];
const eye = (which) => [`eye${which}`, [[seat(eyeball(which)), CHROME], [seat(optic(which)), EYE]]];
const body = (k) => [
    ['spine', spine(), DARK, 16000 * k],
    ['chest', torax(), STEEL, 34000 * k],
    ['chestPistons', chestPistons(), CHROME, 14000 * k],
    ['cables', cables(), HOSE],
    ['waistPistons', waistPistons(), CHROME, 14000 * k],
    ['upperArmL', upper(1), STEEL, 16000 * k],
    ['upperArmR', upper(-1), STEEL, 16000 * k],
    ['forearmL', armL?.inside, STEEL, 9000 * k],
    ['forearmR', armR?.inside, STEEL, 9000 * k],
    ['handL', armL?.outside, STEEL, 14000 * k],
    ['handR', armR?.outside, STEEL, 14000 * k],
    ['pelvis', pelvis(), STEEL, 36000 * k],
    ['hipPistons', hipPistons(), CHROME, 16000 * k],
    ...side('thigh', thigh(), STEEL, 20000 * k),
    ...side('knee', knee(), DARK, 4000 * k),
    ...side('shin', shin(), STEEL, 16000 * k),
    ...side('foot', foot(), STEEL, 14000 * k)
];
const bust = [
    ['head', join3([seat(skull), seat(plate), seat(hatch), seat(head(only(1)))]), STEEL, 50000],
    ['jaw', seat(jaw), STEEL, 14000],
    eye('L'),
    eye('R'),
    ['shoulderL', shoulders(1), STEEL, 14000],
    ['shoulderR', shoulders(-1), STEEL, 14000]
];
const figure = body(0.6);
write('modelos/busto.glb', [...bust, ...figure.filter(([name]) => ['spine', 'chest', 'chestPistons', 'cables', 'upperArmL', 'upperArmR'].includes(name))]);
write('modelos/terminator.glb', [...bust, ...figure]);
write('modelos/iconos.glb', [
    ['head', join3([seat(skull), seat(plate), seat(hatch)]), STEEL, 11000],
    ['jaw', seat(jaw), STEEL, 4000],
    eye('L'),
    eye('R'),
    ['gun', place('arma1', turn(['Z', 90]), 0, [0, 0, 0]), DARK, 12000]
]);
write('modelos/piezas.glb', [
    ['skull', seat(skull), STEEL, 56000],
    ['jaw', seat(jaw), STEEL, 16000],
    eye('L'),
    eye('R'),
    ['plate', seat(plate), STEEL],
    ['hatch', seat(hatch), STEEL],
    ['neck', seat(head(only(1))), DARK, 14000],
    ['shoulders', join3([shoulders(1), shoulders(-1)]), STEEL, 40000],
    ...body(1)
]);
