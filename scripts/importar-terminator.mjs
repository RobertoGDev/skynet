// Convierte las piezas OBJ del usuario en los GLB de la web: las endereza, las coloca, las
// aligera y les da acabado metálico. Uso: npm run terminator -- /mnt/e/Descargas/terminator
//   modelos/terminator.glb  figura montada
//   modelos/busto.glb       cabeza y hombros, para el acceso y los sustos
//   modelos/iconos.glb      cabeza y rifle ligeros, para los iconos del panel
//   modelos/piezas.glb      piezas sueltas para el juego de Montaje
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { CHROME, DARK, EYE, HOSE, STEEL, flip, hose, join3, outer, polygon, shift, socket, solid, split, thick, write } from './malla.mjs';

const from = process.argv[2];
if (!from) throw new Error('Indica la carpeta con los OBJ');
const SCALE = 0.0371; // unidades del autor a las de la web (1 = 10 cm)
const LIFT = 18.2 - 65 * SCALE; // la coronilla queda a 1,82 m
const FRAME = { scale: SCALE, lift: LIFT, credit: 'T-800 Endoskeleton in Parts, de eldrdpre (CGTrader)' };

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
const only = (...labels) => (_, label) => labels.includes(label);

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

mkdirSync('modelos', { recursive: true });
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
write('modelos/busto.glb', [...bust, ...figure.filter(([name]) => ['spine', 'chest', 'chestPistons', 'cables', 'upperArmL', 'upperArmR'].includes(name))], FRAME);
write('modelos/terminator.glb', [...bust, ...figure], FRAME);
write('modelos/iconos.glb', [
    ['head', join3([seat(skull), seat(plate), seat(hatch)]), STEEL, 11000],
    ['jaw', seat(jaw), STEEL, 4000],
    eye('L'),
    eye('R'),
    ['gun', place('arma1', turn(['Z', 90]), 0, [0, 0, 0]), DARK, 12000]
], FRAME);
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
], FRAME);
