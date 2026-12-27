// Herramientas de malla que comparten los importadores: cortes, chapas, tubos y escritura en GLB.
// Una malla es { points: Float32Array, index: Uint32Array }.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function join3(list) {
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

export const flip = (mesh) => mesh && { points: mesh.points.map((v, i) => (i % 3 ? v : -v)), index: mesh.index.map((_, i, all) => all[i - (i % 3) + [0, 2, 1][i % 3]]) }; // espejo izquierda-derecha
export const shift = (mesh, d) => mesh && { ...mesh, points: mesh.points.map((v, i) => v + d[i % 3]) };

/* ---------- Cortes exactos ---------- */
// Parte la malla por la superficie f = 0: cada triángulo atravesado se divide justo en el corte.
// Devuelve el lado f < 0, el otro y las aristas del borde.
export function split(mesh, f) {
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
export function outer(cut, axis, limit) {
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
export function thick({ inside, edge }, depth) {
    const n = inside.points.length, back = inside.points.map((v, i) => v + depth[i % 3]), index = Array.from(inside.index), m = n / 3;
    for (let i = 0; i < inside.index.length; i += 3) index.push(inside.index[i] + m, inside.index[i + 2] + m, inside.index[i + 1] + m);
    edge.forEach(([a, b]) => index.push(a, a + m, b, b, a + m, b + m));
    const points = new Float32Array(n * 2);
    points.set(inside.points);
    points.set(back, n);
    return { points, index: Uint32Array.from(index) };
}
// Hueco donde encaja la chapa: paredes y fondo
export function socket({ inside, outside, edge }, depth) {
    const m = outside.points.length / 3, points = new Float32Array(m * 6), index = Array.from(outside.index);
    points.set(outside.points);
    points.set(outside.points.map((v, i) => v + depth[i % 3]), m * 3);
    inside.index.forEach((v) => index.push(v + m));
    edge.forEach(([a, b]) => index.push(a, a + m, b, b, a + m, b + m));
    return { points, index: Uint32Array.from(index) };
}
// Distancia con signo a un polígono (negativa dentro), con las esquinas algo redondeadas
export const polygon = (corners, round = 0.8) => (u, v) => {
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
export const solid = (geo, matrix) => {
    const g = matrix ? geo.applyMatrix4(matrix) : geo;
    return { points: Float32Array.from(g.attributes.position.array), index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i) };
};
// Tubo corrugado que pasa por los puntos dados, con un manguito en cada extremo
export function hose(list, radius, ribbed = true) {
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

// Tapa los dos lados de un corte plano, o casi, para que las piezas no queden huecas
export function cap(cut, normal) {
    const { points } = cut.inside, next = new Map(cut.edge), lid = [];
    const n = new THREE.Vector3(...normal).normalize(), u = new THREE.Vector3(n.y, n.z, n.x).cross(n).normalize(), v = n.clone().cross(u), p = new THREE.Vector3();
    while (next.size) {
        const loop = [];
        for (let at = next.keys().next().value; next.has(at); ) {
            const to = next.get(at);
            next.delete(at);
            loop.push(at);
            at = to;
        }
        if (loop.length < 3) continue;
        const flat = loop.map((i) => new THREE.Vector2(p.fromArray(points, i * 3).dot(u), p.dot(v)));
        THREE.ShapeUtils.triangulateShape(flat, []).forEach((t) => lid.push(...t.map((i) => loop[i])));
    }
    const add = (side) => ({ points: side.points, index: Uint32Array.from([...side.index, ...lid]) });
    return { inside: add(cut.inside), outside: add(cut.outside), edge: cut.edge };
}

/* ---------- Aligerado y escritura ---------- */
await MeshoptSimplifier.ready;
export const STEEL = { name: 'acero', color: [0.6, 0.64, 0.66], rough: 0.24 };
export const DARK = { name: 'acero oscuro', color: [0.3, 0.33, 0.35], rough: 0.36 };
export const EYE = { name: 'optica', color: [0.2, 0, 0.001], rough: 0.35, glow: [0.799, 0, 0.0033] };
export const HOSE = { name: 'cable', color: [0.05, 0.055, 0.06], rough: 0.5 };
export const CHROME = { name: 'cromo', color: [0.78, 0.8, 0.82], rough: 0.12 };

// Une los vértices repetidos y deja la malla en `budget` triángulos como mucho
export function light(mesh, budget) {
    if (mesh.index.length <= budget * 3) return mesh;
    const [index] = MeshoptSimplifier.simplify(mesh.index, mesh.points, 3, budget * 3, 0.01, ['LockBorder']);
    return { points: mesh.points, index };
}
export function geometry(mesh, budget, { scale, lift }) {
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mesh.points, 3)).setIndex(new THREE.BufferAttribute(mesh.index, 1));
    geo = mergeVertices(geo, 1e-3);
    const index = Uint32Array.from(geo.index.array);
    if (budget && index.length > budget * 3) geo.setIndex(new THREE.BufferAttribute(MeshoptSimplifier.simplify(index, geo.attributes.position.array, 3, budget * 3, 0.02, ['LockBorder'])[0], 1));
    geo = mergeVertices(toCreasedNormals(geo, 0.6), 1e-3);
    return geo.scale(scale, scale, scale).translate(0, lift, 0);
}
export function write(file, parts, frame) {
    const gltf = { asset: { version: '2.0', copyright: frame.credit }, scene: 0, scenes: [{ nodes: [], extras: { colocado: true } }], nodes: [], meshes: [], accessors: [], bufferViews: [], materials: [], buffers: [{}], extensionsUsed: ['KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired: ['KHR_mesh_quantization'] };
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
        const shapes = layers.map(([mesh, look, budget]) => [geometry(mesh, budget, frame), look]);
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
