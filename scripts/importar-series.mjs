// Convierte los STL del T-600 y del T-X en las piezas del juego de Montaje.
// Uso: npm run series -- <carpeta con los STL del T-600> <STL del T-X>
//   modelos/t600.glb  modelos/tx.glb
// Los STL llegan montados y soldados: aquí se cortan por sus juntas. Las medidas de cada corte
// están en unidades del autor, con x a la izquierda de la unidad, y hacia arriba y z al frente.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { EYE, cap, join3, light, outer, polygon, socket, solid, split, thick, write } from './malla.mjs';

const [folder, single] = process.argv.slice(2);
if (!folder && !single) throw new Error('Indica la carpeta del T-600 y el STL del T-X («-» para saltar uno)');

/* ---------- Lectura ---------- */
// STL binario con los vértices ya soldados. `center` pasa a ser el origen en planta
function readStl(file, budget, [cx, cy] = [0, 0]) {
    const data = readFileSync(file), count = data.readUInt32LE(80), index = new Uint32Array(count * 3);
    const bits = 2 ** Math.ceil(Math.log2(count * 2)), table = new Int32Array(bits).fill(-1), places = new Float32Array(count * 9);
    const seen = new Int32Array(3), raw = new Int32Array(count * 9);
    let used = 0;
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
        const at = 84 + i * 50 + 12 + k * 12;
        for (let j = 0; j < 3; j++) seen[j] = data.readInt32LE(at + j * 4);
        let slot = (Math.imul(seen[0], 73856093) ^ Math.imul(seen[1], 19349663) ^ Math.imul(seen[2], 83492791)) >>> 0;
        slot = (slot ^ (slot >>> 15)) & (bits - 1);
        for (; table[slot] >= 0; slot = (slot + 1) & (bits - 1)) {
            const o = table[slot] * 3;
            if (raw[o] === seen[0] && raw[o + 1] === seen[1] && raw[o + 2] === seen[2]) break;
        }
        if (table[slot] < 0) {
            raw.set(seen, used * 3);
            places.set([data.readFloatLE(at) - cx, data.readFloatLE(at + 8), cy - data.readFloatLE(at + 4)], used * 3);
            table[slot] = used++;
        }
        index[i * 3 + k] = table[slot];
    }
    return light({ points: places.slice(0, used * 3), index }, budget);
}

/* ---------- Cortes ---------- */
const X = [1, 0, 0], Y = [0, 1, 0];
const above = (mesh, y) => cap(split(mesh, (_, v) => y - v), Y); // inside: lo que queda por encima
const halves = (mesh) => {
    const { inside, outside } = split(mesh, (x) => -x);
    return { L: inside, R: outside };
};
// Ojo entero: la bola se separa del cráneo y lleva delante la óptica encendida
const lens = ([x, y, z], radius) => solid(new THREE.SphereGeometry(radius, 32, 20), new THREE.Matrix4().setPosition(x, y, z));
// Placa de la sien y tapa superior, con el hueco donde encajan
function lids(skull, { plate, hatch }) {
    const side = outer(split(skull, (x, y, z) => (x > plate.from ? plate.shape(z, y) : 9)), 0, plate.limit);
    const top = outer(split(socket(side, [-(plate.well ?? plate.deep * 1.6), 0, 0]), (x, y, z) => (y > hatch.from ? hatch.shape(x, z) : 9)), 1, hatch.from);
    return { plate: thick(side, [-plate.deep, 0, 0]), hatch: thick(top, [0, -hatch.deep, 0]), skull: socket(top, [0, -hatch.deep * 1.6, 0]) };
}

mkdirSync('modelos', { recursive: true });

/* ---------- T-600 ---------- */
if (folder && folder !== '-') {
    const names = readdirSync(folder);
    const part = (name, budget) => {
        const file = names.find((n) => n.toLowerCase().includes(`${name.toLowerCase()}.stl`));
        if (!file) throw new Error(`Falta la pieza «${name}»`);
        return readStl(join(folder, file), budget, [0, -65]);
    };
    const IRON = { name: 'acero', color: [0.34, 0.33, 0.31], rough: 0.4 };
    const COAL = { name: 'acero oscuro', color: [0.15, 0.15, 0.15], rough: 0.46 };
    const ROD = { name: 'cromo', color: [0.62, 0.62, 0.6], rough: 0.2 };
    const flat = (list) => polygon(list.map(([z, y]) => [z - 65, y]), 0);

    const neckLine = flat([[38, 143], [50, 145], [50.8, 158], [68.6, 158], [69, 150], [70, 140], [70.2, 132], [72.5, 130], [78, 127], [78, 80], [38, 80]]);
    const jawLine = flat([[115, 141.8], [92, 141.8], [88.5, 147], [85, 149], [82, 157], [72, 157.5], [69, 156], [66, 150], [66, 118], [115, 118]]);
    const temple = flat([[57.5, 173], [59, 181], [65, 186.5], [77, 187], [84, 182], [87, 173], [84, 168], [78, 169.5], [74, 167], [60, 169]]);
    const crown = polygon([[-9, -13], [9, -13], [11, -1], [9, 15], [-9, 15], [-11, -1]], 0.5);
    const EYES = { L: [11.2, 166, 29], R: [-11.1, 166, 29] };

    const cutNeck = split(part('Skull stl', 420000), (_, y, z) => neckLine(z, y));
    const cutJaw = split(cutNeck.outside, (_, y, z) => jawLine(z, y));
    let bone = cutJaw.outside;
    const balls = Object.entries(EYES).map(([side, [x, y, z]]) => {
        const cut = split(bone, (a, b, c) => Math.hypot(a - x, b - y, c - z) - 5.7);
        bone = cut.outside;
        return [`eye${side}`, [[cut.inside, ROD, 5000], [part(`eyeball pupil (Glas) ${side === 'L' ? 'L' : 'P'}`, 1e6), EYE]]];
    });
    const { skull, plate, hatch } = lids(bone, { plate: { shape: temple, from: 12, limit: 15, deep: 1.4 }, hatch: { shape: crown, from: 192, deep: 1.4 } });

    const cutTorso = split(part('tors', 420000), (x, y, z) => 8 - z); // inside: el peto
    const hips = part('pelvic', 420000);
    const cutSpine = cap(split(hips, (_, y) => -84 - y), Y);
    const cutPistons = split(cutSpine.outside, (x, y) => Math.max(Math.abs(x) - 33, y + 134));
    const cutThighs = split(cutPistons.outside, (x, y) => (y > -106 ? 1 : y < -140 ? -1 : 38.5 - Math.abs(x)));
    const cutKnees = above(cutThighs.inside, -257);
    const thigh = halves(cutKnees.inside), knee = halves(cutKnees.outside);
    const limbs = ['L', 'R'].flatMap((side) => {
        const p = side === 'L' ? 'L' : 'P';
        const arm = above(part(`shoulder joint ${p}`, 200000), 57), low = above(part(`ulnar bone ${p}`, 260000), -122.5);
        const leg = above(part(`shinbone ${p}`, 200000), -410), foot = above(leg.outside, -452.4);
        return [
            [`shoulder${side}`, arm.inside, COAL, 9000],
            [`upperArm${side}`, arm.outside, IRON, 12000],
            [`forearm${side}`, low.inside, IRON, 13000],
            [`hand${side}`, low.outside, IRON, 14000],
            [`thigh${side}`, thigh[side], IRON, 17000],
            [`knee${side}`, knee[side], COAL, 9000],
            [`shin${side}`, leg.inside, IRON, 15000],
            [`foot${side}`, foot.inside, IRON, 10000]
        ];
    });
    const both = (name) => join3([part(`${name} L`, 30000), part(`${name} P`, 30000)]);
    write('modelos/t600.glb', [
        ['skull', skull, IRON, 52000],
        ['jaw', cutJaw.inside, IRON, 17000],
        ...balls,
        ['plate', plate, IRON],
        ['hatch', hatch, IRON],
        ['neck', cutNeck.inside, COAL, 16000],
        ['cables', join3([both('skull connector joint'), both('skull tube')]), ROD, 16000],
        ['spine', cutSpine.inside, COAL, 9000],
        ['frame', cutTorso.outside, IRON, 44000],
        ['chest', cutTorso.inside, IRON, 34000],
        ['waistPistons', both('pelvic tube'), ROD, 12000],
        ['pelvis', cutThighs.outside, IRON, 26000],
        ['hipPistons', cutPistons.inside, ROD, 20000],
        ...limbs
    ], { scale: 0.02885, lift: 13.25, credit: 'T-600 Terminator Salvation V2, de skynet-2029 (CGTrader)' });
}

/* ---------- T-X ---------- */
if (single && single !== '-') {
    const SILVER = { name: 'acero', color: [0.6, 0.65, 0.71], rough: 0.2 };
    const BLUE = { name: 'acero oscuro', color: [0.24, 0.29, 0.35], rough: 0.3 };
    const all = above(readStl(single, 700000, [165, 155]), 3.5).inside; // sin la peana; el centro, en y = 155 del autor
    const flat = (list) => polygon(list.map(([z, y]) => [z - 5, y]), 0);

    const armR = polygon([[-9, 126.2], [-8.3, 125.8], [-6.7, 124.5], [-6.6, 122], [-7.6, 119.8], [-9, 118.5], [-9.3, 116.5], [-10.6, 114.5], [-11.5, 112], [-11.5, 108], [-12, 104], [-12.5, 100], [-14, 94], [-16.5, 88], [-17, 55], [-40, 55], [-40, 126.2]], 0);
    const armL = polygon([[10.8, 125.4], [10, 123], [10, 120.5], [10.8, 118.8], [12, 117], [12.1, 114], [12.6, 111], [12.6, 108], [13.5, 104], [15, 99], [16, 90], [17, 55], [40, 55], [40, 125.4]], 0);
    const neckLine = flat([[-3, 127.6], [-3, 139], [4.2, 138.2], [5.2, 137], [7.6, 136.3], [8.7, 135.3], [9.5, 133.7], [11.5, 131.4], [12.6, 129.6], [12.6, 125.5], [9, 125.6], [5, 126.6]]);
    const jawLine = flat([[19, 131.9], [13.2, 131.9], [11.5, 135], [9.3, 135.5], [9.6, 133.5], [11.3, 131.3], [12.5, 129], [14, 126.5], [19, 126.5]]);
    const temple = flat([[7.2, 141.5], [8.2, 143], [12, 143.3], [13.2, 141.8], [13.1, 139.3], [11.8, 137.8], [8.4, 137.8], [7, 139.3]]);
    const crown = polygon([[-1.4, 1.5], [4, 1.5], [4.7, 5], [3.6, 8], [-1, 8], [-2, 5]], 0.2);

    const cutR = cap(split(all, (x, y) => armR(x, y)), X), cutL = cap(split(cutR.outside, (x, y) => armL(x, y)), X);
    const cutNeck = split(cutL.outside, (x, y, z) => Math.max(neckLine(z, y), Math.abs(x - 1) - 5.4));
    const cutHead = split(cutNeck.outside, (x, y, z) => Math.max(127.6 - y, 3.6 - z - 5 + (138 - y) * 0.6, Math.abs(x - 1.5) - 7));
    const cutJaw = split(cutHead.inside, (_, y, z) => jawLine(z, y));
    const { skull, plate, hatch } = lids(cutJaw.outside, { plate: { shape: temple, from: 3, limit: 4.4, deep: 0.35, well: 1.5 }, hatch: { shape: crown, from: 146, deep: 0.35 } });
    const trunk = above(cutHead.outside, 101.7);
    const cutChest = split(trunk.inside, (x, y, z) => 1 - z);
    const cutBelly = cap(split(trunk.outside, (x, y) => Math.min(97, 90.3 + 0.17 * x * x) - y), Y);
    const cutHips = above(cutBelly.outside, 76), cutThigh = above(cutHips.outside, 50.3), cutShin = above(cutThigh.outside, 13.6);
    const thigh = halves(cutThigh.inside), shin = halves(cutShin.inside), foot = halves(cutShin.outside);
    const limbs = [['L', cutL.inside, 113.4, [27.8, 82], [0.35, -0.94]], ['R', cutR.inside, 114.4, [-24, 84.3], [-0.45, -0.89]]].flatMap(([side, arm, deltoid, wrist, way]) => {
        const top = above(arm, deltoid), mid = above(top.outside, 100);
        const hand = cap(split(mid.outside, (x, y) => -((x - wrist[0]) * way[0] + (y - wrist[1]) * way[1])), [...way, 0]);
        return [
            [`shoulder${side}`, top.inside, BLUE, 10000],
            [`upperArm${side}`, mid.inside, SILVER, 14000],
            [`forearm${side}`, hand.outside, SILVER, 16000],
            [`hand${side}`, hand.inside, SILVER, 18000],
            [`thigh${side}`, thigh[side], SILVER, 24000],
            [`shin${side}`, shin[side], SILVER, 20000],
            [`foot${side}`, foot[side], SILVER, 14000]
        ];
    });
    const iris = (x) => [[lens([x, 137.1, 11.45], 0.5), EYE]];
    write('modelos/tx.glb', [
        ['skull', skull, SILVER, 52000],
        ['jaw', cutJaw.inside, SILVER, 9000],
        ['eyeL', iris(4.7)],
        ['eyeR', iris(0)],
        ['plate', plate, BLUE],
        ['hatch', hatch, SILVER],
        ['neck', cutNeck.inside, BLUE, 16000],
        ['spine', cutBelly.inside, BLUE, 22000],
        ['frame', cutChest.outside, BLUE, 46000],
        ['chest', cutChest.inside, SILVER, 40000],
        ['pelvis', cutHips.inside, SILVER, 46000],
        ...limbs
    ], { scale: 0.1178, lift: 0.188, credit: 'T-X Terminatrix Endoskeleton, de Model Magic (Printables)' });
}
