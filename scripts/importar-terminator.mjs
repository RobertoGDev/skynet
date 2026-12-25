// Convierte las piezas OBJ del usuario en los GLB de la web: las endereza, las coloca, las
// aligera y les da acabado metálico. Uso: npm run terminator -- /mnt/e/Descargas/terminator
//   modelos/terminator.glb  figura montada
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

const HEAD = axes([0, 0, 1], [0, -1, 0], [1, 0, 0]); // venía boca abajo
// Encaja el cuello sobre la columna: mismo eje y sin hueco. Los recortes de ojos, placa y
// mandíbula se miden con la cabeza sin desplazar.
const SEAT = [-0.3, -3.5, 1.6];
const head = (keep) => place('head', HEAD, [191.9, -3.1, -12], [SEAT[0], SEAT[1], SEAT[2] - 2], keep && ((m, label) => keep(m.map((v, i) => v - SEAT[i]), label)));
const EYES = [[8, 35.8], [-7.4, 36.6]]; // centro de cada pupila
const isEye = (label) => label === 2 || label === 3;
const inPupil = ([x, y, z]) => EYES.some(([ex, ey]) => Math.hypot(x - ex, y - ey) < 2.5) && z > 16;
const pupils = (side) => head((m, label) => isEye(label) && inPupil(m) && (!side || m[0] * side > 0));
const inPlate = ([x, y, z]) => x > 9 && ((y - 50) / 8.5) ** 2 + ((z + 1) / 11) ** 2 < 1;
const inJaw = ([, y, z], label) => label === 0 && y < (z > 14 ? 13.5 : 20);

const torax = () => place('torax', axes([-1, 0, 0], [0, -1, 0], [0, 0, 1]), [4, 27.9, 190], [0, -6, 4]);
const spine = () => place('spine', turn(['Y', -38.1], ['Z', -6], ['X', -1.7]), 6, [0.7, 1, -0.9]);
const shoulders = (side) => join3(side > 0
    ? [place('omoplatoA', turn(['Y', 180]), [7.4, 2, -188], [48, -18, -22]), place('hombroA', turn(['Y', -90]), [-191.5, -65.7, -4], [48, -22, -14])]
    : [place('omoplatoB', turn(['Y', 0]), [-7.4, 2, 204], [-48, -18, -22]), place('hombroB', turn(['Y', 90]), [188, -72, 5.5], [-48, -22, -14])]);
const hips = () => place('pelfem', axes([1, 0, 0], [0, 0, 1], [0, -1, 0]), 8, [0, -116, 0]);

/* ---------- Aligerado y escritura ---------- */
await MeshoptSimplifier.ready;
const STEEL = { name: 'acero', color: [0.6, 0.64, 0.66], rough: 0.24 };
const DARK = { name: 'acero oscuro', color: [0.3, 0.33, 0.35], rough: 0.36 };
const EYE = { name: 'optica', color: [0.16, 0.01, 0.005], rough: 0.4, glow: [1, 0.004, 0.001] };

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
    for (const [name, mesh, look, budget] of parts) {
        if (!mesh?.index.length) {
            console.log('falta', name);
            continue;
        }
        if (!looks.includes(look)) {
            looks.push(look);
            gltf.materials.push({ name: look.name, pbrMetallicRoughness: { baseColorFactor: [...look.color, 1], metallicFactor: look.glow ? 0 : 1, roughnessFactor: look.rough }, ...(look.glow && { emissiveFactor: look.glow, extensions: { KHR_materials_emissive_strength: { emissiveStrength: 1.6 } } }) });
        }
        const geo = geometry(mesh, budget);
        geo.computeBoundingBox();
        const mid = geo.boundingBox.getCenter(new THREE.Vector3());
        geo.translate(-mid.x, -mid.y, -mid.z).computeBoundingBox();
        const count = geo.attributes.position.count, normals = new Int8Array(count * 4), index = Uint32Array.from(geo.index.array);
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round(geo.attributes.normal.array[i * 3 + k] * 127);
        const add = (a) => gltf.accessors.push(a) - 1;
        const position = add({ bufferView: view(Float32Array.from(geo.attributes.position.array), 34962), componentType: 5126, count, type: 'VEC3', min: geo.boundingBox.min.toArray(), max: geo.boundingBox.max.toArray() });
        const normal = add({ bufferView: view(normals, 34962, 4), componentType: 5120, normalized: true, count, type: 'VEC3' });
        const indices = add({ bufferView: view(index, 34963), componentType: 5125, count: index.length, type: 'SCALAR' });
        gltf.meshes.push({ name, primitives: [{ attributes: { POSITION: position, NORMAL: normal }, indices, material: looks.indexOf(look) }] });
        gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh: gltf.meshes.length - 1, translation: mid.toArray() }) - 1);
        total += index.length / 3;
        console.log(name.padEnd(12), String(index.length / 3).padStart(7), 'tri ', mid.toArray().map((v) => v.toFixed(2)).join(' '));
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
write('modelos/terminator.glb', [
    ['head', head((m, label) => !(isEye(label) && inPupil(m))), STEEL, 70000],
    ['eyes', pupils(), EYE],
    ['spine', spine(), DARK, 16000],
    ['chest', torax(), STEEL, 34000],
    ['shoulderL', shoulders(1), STEEL, 24000],
    ['shoulderR', shoulders(-1), STEEL, 24000],
    ['hips', hips(), STEEL, 60000]
]);
write('modelos/piezas.glb', [
    ['skull', head((m, label) => !(isEye(label) && inPupil(m)) && !(label !== 1 && !isEye(label) && inPlate(m)) && !inJaw(m, label) && label !== 1), STEEL, 50000],
    ['jaw', head(inJaw), STEEL, 16000],
    ['eyeL', pupils(1), EYE],
    ['eyeR', pupils(-1), EYE],
    ['plate', head((m, label) => label !== 1 && !isEye(label) && inPlate(m)), STEEL],
    ['neck', head((m, label) => label === 1), DARK, 14000],
    ['spine', spine(), DARK, 16000],
    ['chest', torax(), STEEL, 34000],
    ['shoulders', join3([shoulders(1), shoulders(-1)]), STEEL, 40000],
    ['pelvis', place('pelvis', turn(['X', 25]), 8, [0, -116, 0]), STEEL, 40000],
    ['thighL', place('femur1', turn(['X', 0]), 30, [27, -172, 0]), STEEL, 24000],
    ['thighR', place('femur2', turn(['Z', 180]), 30, [-27, -172, 0]), STEEL, 24000]
]);
