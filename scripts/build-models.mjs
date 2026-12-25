// Esculpe las piezas del endoesqueleto con campos de distancia (SDF) y las exporta a
// public/models/endo.glb. Uso: npm run models
// Unidades: 1 = 10 cm. El cuerpo mira a +Z, los pies están en y = 0.
import { writeFileSync } from 'node:fs';

const { min, max, abs, hypot, sqrt, cos, sin, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x));

/* ---------- Primitivas (devuelven distancia) ---------- */
const sphere = (cx, cy, cz, r) => (x, y, z) => hypot(x - cx, y - cy, z - cz) - r;
const ellipsoid = (cx, cy, cz, a, b, c) => (x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const k0 = hypot(px / a, py / b, pz / c);
    const k1 = hypot(px / (a * a), py / (b * b), pz / (c * c));
    return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
const box = (cx, cy, cz, a, b, c, r = 0) => (x, y, z) => {
    const qx = abs(x - cx) - a + r, qy = abs(y - cy) - b + r, qz = abs(z - cz) - c + r;
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
// Cápsula de radio variable
const rod = (a, b, ra, rb = ra) => {
    const [ax, ay, az] = a;
    const bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az;
    const len2 = bx * bx + by * by + bz * bz;
    return (x, y, z) => {
        const px = x - ax, py = y - ay, pz = z - az;
        const h = clamp((px * bx + py * by + pz * bz) / len2, 0, 1);
        return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
    };
};
// Cilindro de extremos planos
const tube = (a, b, r, round = 0.02) => {
    const [ax, ay, az] = a;
    const bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az;
    const len = hypot(bx, by, bz);
    const ux = bx / len, uy = by / len, uz = bz / len;
    return (x, y, z) => {
        const px = x - ax, py = y - ay, pz = z - az;
        const h = px * ux + py * uy + pz * uz;
        const dr = hypot(px - ux * h, py - uy * h, pz - uz * h) - r + round;
        const dh = abs(h - len / 2) - len / 2 + round;
        return min(max(dr, dh), 0) + hypot(max(dr, 0), max(dh, 0)) - round;
    };
};
const ring = (cx, cy, cz, axis, R, r) => (x, y, z) => {
    const p = [x - cx, y - cy, z - cz];
    const h = p[axis];
    const q = hypot(p[(axis + 1) % 3], p[(axis + 2) % 3]) - R;
    return hypot(q, h) - r;
};
const path = (points, r) => union(...points.slice(1).map((p, i) => rod(points[i], p, r)));

/* ---------- Operaciones ---------- */
const union = (...f) => (x, y, z) => {
    let d = Infinity;
    for (const g of f) d = min(d, g(x, y, z));
    return d;
};
const smooth = (k, ...f) => (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) {
        const e = f[i](x, y, z);
        const h = max(k - abs(d - e), 0) / k;
        d = min(d, e) - h * h * k * 0.25;
    }
    return d;
};
const cut = (f, ...g) => (x, y, z) => {
    let d = f(x, y, z);
    for (const h of g) d = max(d, -h(x, y, z));
    return d;
};
const softCut = (k, f, ...g) => (x, y, z) => {
    let d = f(x, y, z);
    for (const c of g) {
        const e = -c(x, y, z);
        const h = max(k - abs(d - e), 0) / k;
        d = max(d, e) + h * h * k * 0.25;
    }
    return d;
};
const both = (...f) => (x, y, z) => {
    let d = -Infinity;
    for (const g of f) d = max(d, g(x, y, z));
    return d;
};
const sym = (f) => (x, y, z) => f(abs(x), y, z);
const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;
// Junta entre chapas: surco de anchura w y fondo dep allí donde plane = 0
const seam = (f, plane, w = 0.012, dep = 0.03) => (x, y, z) => {
    const d = f(x, y, z);
    if (abs(d) > dep * 3) return d;
    const k = plane(x, y, z) / w;
    return d + dep * Math.exp(-k * k);
};
// Junta de rótula con su tapa y su tornillo
const joint = (cx, cy, cz, r, w, axis = 0) => {
    const e = [0, 0, 0];
    e[axis] = 1;
    const at = (k) => [cx + e[0] * k, cy + e[1] * k, cz + e[2] * k];
    return cut(
        union(tube(at(-w), at(w), r, 0.04), tube(at(-w * 1.18), at(w * 1.18), r * 0.62, 0.02)),
        tube(at(w * 1.1), at(w * 1.4), r * 0.3, 0.01),
        tube(at(-w * 1.4), at(-w * 1.1), r * 0.3, 0.01)
    );
};
// Pistón hidráulico: camisa gruesa y vástago fino
const piston = (a, b, r, k = 0.55) => {
    const m = a.map((v, i) => v + (b[i] - v) * k);
    return union(tube(a, m, r, 0.015), rod(a, b, r * 0.48), sphere(...a, r * 1.15), sphere(...b, r * 0.95), tube(m, m.map((v, i) => v + (b[i] - a[i]) * 0.03), r * 1.25, 0.01));
};

/* ---------- Cabeza (origen local en el centro del cráneo) ---------- */
const HEAD = [0, 16.95, 0.1];
const at = (f, [ox, oy, oz], s = 1) => (x, y, z) => f((x - ox) / s, (y - oy) / s, (z - oz) / s) * s;

const cranium = smooth(
    0.22,
    ellipsoid(0, 0.36, -0.16, 0.76, 0.76, 0.95),
    ellipsoid(0, 0.2, 0.42, 0.6, 0.55, 0.42),
    sym(ellipsoid(0.42, 0.1, -0.35, 0.36, 0.46, 0.5))
);
const midface = smooth(
    0.12,
    ellipsoid(0, -0.18, 0.4, 0.42, 0.42, 0.42),
    sym(rod([0.12, 0.09, 0.84], [0.52, 0.07, 0.6], 0.1, 0.1)), // arco de la ceja
    sym(rod([0.3, -0.3, 0.72], [0.6, -0.14, 0.32], 0.1, 0.085)), // pómulo
    sym(rod([0.6, -0.14, 0.32], [0.68, -0.04, -0.1], 0.075)),
    rod([0, 0.06, 0.86], [0, -0.16, 0.9], 0.06, 0.05), // puente de la nariz
    ellipsoid(0, -0.55, 0.56, 0.3, 0.17, 0.27)
);
let skullShape = smooth(0.14, cranium, midface);
skullShape = softCut(
    0.05,
    skullShape,
    sym(ellipsoid(0.275, -0.075, 0.86, 0.185, 0.15, 0.3)), // cuencas
    sym(ellipsoid(0.07, -0.33, 0.93, 0.065, 0.13, 0.2)), // fosa nasal
    sym(ellipsoid(0.86, 0.1, 0.18, 0.2, 0.25, 0.36)), // sien
    sym(ellipsoid(0.72, -0.42, -0.05, 0.24, 0.26, 0.4)),
    ellipsoid(0, -0.62, -0.25, 0.5, 0.42, 0.62)
);
skullShape = seam(skullShape, (x, y) => abs(x) - 0.3 - max(0, 0.4 - y) * 0.25, 0.022, 0.028);
skullShape = seam(skullShape, (x, y, z) => (y > 0.3 ? z - 0.34 : 1), 0.022, 0.028);
skullShape = seam(skullShape, (x, y, z) => (z < 0.3 ? y - 0.3 : 1), 0.022, 0.028);
const upperTeeth = [];
const lowerTeeth = [];
for (let i = -5; i <= 5; i++) {
    const a = i * 0.215;
    const px = 0.29 * sin(a), pz = 0.52 + 0.3 * cos(a);
    const w = 0.028 - abs(i) * 0.0008;
    upperTeeth.push(rod([px, -0.62, pz], [px * 0.98, -0.745, pz - 0.005], w * 1.05, w));
    lowerTeeth.push(rod([px * 0.96, -0.79, pz - 0.02], [px * 0.96, -0.9, pz - 0.025], w, w));
}
const CHIP_BOX = box(0.5, 0.75, 0.1, 0.15, 0.31, 0.18, 0.03);
const skull = cut(
    union(
        cut(skullShape, sym(sphere(0.27, -0.075, 0.68, 0.155))),
        ...upperTeeth,
        sym(ring(0.27, -0.075, 0.73, 2, 0.125, 0.026)), // montura de la óptica
        // Mecanismo de la sien
        sym(tube([0.6, 0.1, 0.2], [0.7, 0.1, 0.2], 0.13)),
        sym(ring(0.69, 0.1, 0.2, 0, 0.09, 0.018)),
        sym(piston([0.68, 0.02, 0.02], [0.66, -0.36, 0.18], 0.045)),
        sym(tube([0.57, 0.1, -0.12], [0.67, 0.1, -0.12], 0.07)),
        // Base del cráneo
        tube([0, -0.32, -0.25], [0, -0.62, -0.3], 0.26, 0.04)
    ),
    CHIP_BOX
);
const jaw = seam(
    cut(
        union(
            smooth(
                0.09,
                sym(rod([0.63, -0.32, 0.02], [0.55, -0.82, 0.14], 0.085, 0.1)),
                sym(rod([0.55, -0.82, 0.14], [0.26, -1.03, 0.68], 0.1, 0.1)),
                rod([-0.26, -1.03, 0.68], [0.26, -1.03, 0.68], 0.105),
                ellipsoid(0, -1.0, 0.72, 0.25, 0.115, 0.14)
            ),
            both(smooth(0.05, ellipsoid(0, -0.95, 0.52, 0.33, 0.09, 0.33)), (x, y, z) => 0.38 - z),
            ...lowerTeeth,
            sym(tube([0.55, -0.32, 0.02], [0.72, -0.32, 0.02], 0.12)),
            sym(ring(0.72, -0.32, 0.02, 0, 0.075, 0.018))
        ),
        sym(ellipsoid(0.62, -0.83, 0.25, 0.1, 0.055, 0.12)),
        sym(tube([0.7, -0.32, 0.02], [0.8, -0.32, 0.02], 0.045))
    ),
    (x) => abs(x) - 0.16,
    0.02,
    0.03
);
const eyeL = union(ellipsoid(0.27, -0.075, 0.72, 0.082, 0.082, 0.07), tube([0.27, -0.075, 0.5], [0.27, -0.075, 0.68], 0.06));
const plate = both(shell(cranium, 0.028), box(0.5, 0.64, 0.1, 0.25, 0.27, 0.23, 0.05));
const plateBolts = union(...[[0.4, 0.78, 0.26], [0.42, 0.79, -0.07], [0.66, 0.48, 0.24], [0.68, 0.48, -0.06]].map((p) => {
    // Cada tornillo se apoya en la superficie del cráneo
    const n = hypot(...p);
    let k = 1;
    for (let i = 0; i < 40; i++) k -= cranium(p[0] * k, p[1] * k, p[2] * k) / n;
    return sphere(p[0] * k, p[1] * k, p[2] * k, 0.036);
}));
const cpu = union(
    box(0.5, 0.66, 0.1, 0.1, 0.035, 0.12, 0.01),
    ...[-0.08, -0.04, 0, 0.04, 0.08].map((k) => box(0.5, 0.695, 0.1 + k, 0.085, 0.012, 0.012, 0.004)),
    ...[-0.07, -0.025, 0.02, 0.065].flatMap((k) => [rod([0.38, 0.66, 0.1 + k], [0.38, 0.6, 0.1 + k], 0.009), rod([0.62, 0.66, 0.1 + k], [0.62, 0.6, 0.1 + k], 0.009)])
);
const ram = union(...[-0.055, 0.055].flatMap((k) => [box(0.5, 0.52, 0.1 + k, 0.1, 0.06, 0.014, 0.004), ...[-0.06, 0, 0.06].map((q) => box(0.5 + q, 0.525, 0.1 + k + 0.016, 0.022, 0.035, 0.012, 0.004))]));

/* ---------- Tronco ---------- */
const vertebra = (y, z, s = 1) => union(tube([0, y - 0.11 * s, z], [0, y + 0.11 * s, z], 0.24 * s, 0.05), sym(rod([0.12 * s, y, z - 0.1], [0.36 * s, y + 0.03, z - 0.2], 0.06 * s, 0.045 * s)), rod([0, y, z - 0.15], [0, y - 0.06, z - 0.4 * s], 0.07 * s, 0.04 * s));
const neck = union(
    ...[15.35, 15.7, 16.02, 16.3].map((y, i) => vertebra(y, -0.1 - i * 0.01, 0.85)),
    rod([0, 15.1, -0.12], [0, 16.75, -0.12], 0.13),
    sym(piston([0.5, 15.0, 0.3], [0.32, 16.65, 0.02], 0.085)),
    sym(piston([0.42, 15.05, -0.5], [0.3, 16.65, -0.35], 0.075)),
    sym(path([[0.22, 15.1, 0.25], [0.3, 15.7, 0.38], [0.2, 16.6, 0.15]], 0.035))
);
const spine = union(
    ...[10.55, 10.95, 11.35, 11.75, 12.15, 12.55, 12.95, 13.35, 13.75, 14.15, 14.55].map((y) => vertebra(y, -0.45 - sin(((y - 10.4) / 4.4) * PI) * 0.18, 1.12)),
    path([[0, 10.3, -0.42], [0, 11.5, -0.58], [0, 12.6, -0.63], [0, 13.8, -0.55], [0, 15.1, -0.2]], 0.17),
    sym(piston([0.62, 10.4, -0.2], [0.55, 12.2, -0.55], 0.12)),
    sym(path([[0.3, 10.4, -0.05], [0.42, 11.3, 0.0], [0.34, 12.3, -0.2]], 0.05)),
    sym(path([[0.4, 10.4, 0.1], [0.55, 11.3, 0.12], [0.45, 12.3, -0.1]], 0.04))
);
// Costillas: elipses que se cortan por delante y por detrás
const rib = (y, a, c, tilt, r) => (x, y0, z) => {
    const yy = y0 - y + tilt * z;
    const q = hypot(x / a, z / c);
    const flat = (q - 1) * min(a, c) * 0.92;
    return max(hypot(flat, yy) - r, 0.28 - abs(x) + (z > 0 ? 0 : -0.2)) * 0.85;
};
const chestBody = smooth(0.35, ellipsoid(0, 13.75, -0.05, 1.62, 1.25, 1.02), sym(ellipsoid(0.85, 14.15, 0.35, 0.86, 0.68, 0.72)));
let chestPlates = both(shell(chestBody, 0.07), (x, y, z) => 0.05 - z, (x, y) => 13.05 + abs(x) * 0.18 - y, (x, y) => y - 14.95);
chestPlates = seam(chestPlates, (x, y) => y - 13.75 - abs(x) * 0.12, 0.04, 0.2);
chestPlates = cut(chestPlates, box(0, 13.6, 1, 0.16, 2, 1.2, 0.05));
chestPlates = seam(chestPlates, (x, y) => (y > 13.75 ? abs(x) - 1.05 - (y - 13.75) * 0.35 : 1), 0.04, 0.2);
const chest = union(
    chestPlates,
    ...[13.05, 12.68, 12.31, 11.96].map((y, i) => rib(y, 1.45 - i * 0.1, 0.98 - i * 0.05, 0.22, 0.095 - i * 0.006)),
    ...[14.3, 13.9, 13.5].map((y) => both(rib(y, 1.52, 1.0, 0.18, 0.095), (x, yy, z) => z - 0.05)),
    tube([0, 12.75, 0.93], [0, 14.7, 0.72], 0.13, 0.04),
    box(0, 13.5, 0.98, 0.2, 0.32, 0.1, 0.04),
    sym(piston([0.35, 12.2, 0.85], [0.7, 13.1, 0.92], 0.07)),
    box(0, 14.55, -0.85, 0.62, 0.42, 0.13, 0.08)
);
const shoulders = union(
    sym(rod([0.25, 15.0, 0.35], [1.75, 14.95, 0.05], 0.14, 0.17)),
    sym(rod([0.35, 14.95, -0.45], [1.75, 14.9, -0.2], 0.16, 0.18)),
    sym(joint(2.02, 14.72, -0.05, 0.42, 0.26)),
    sym(ellipsoid(2.05, 15.02, -0.05, 0.42, 0.22, 0.46)),
    tube([-0.35, 15.0, -0.05], [0.35, 15.0, -0.05], 0.3, 0.08),
    sym(piston([0.55, 14.75, -0.7], [1.72, 14.65, -0.45], 0.1)),
    sym(box(1.0, 14.85, -0.62, 0.5, 0.22, 0.07, 0.05))
);
const cell = union(
    tube([0, 13.15, 0.05], [0, 14.05, 0.05], 0.36, 0.08),
    ...[13.3, 13.5, 13.7, 13.9].map((y) => ring(0, y, 0.05, 1, 0.37, 0.045)),
    tube([0, 13.02, 0.05], [0, 14.2, 0.05], 0.2, 0.04),
    sym(rod([0.2, 14.12, 0.05], [0.2, 13.1, 0.05], 0.03))
);
const pump = union(
    sym(tube([0.42, 12.35, 0.1], [0.42, 12.95, 0.1], 0.2, 0.06)),
    rod([-0.42, 12.9, 0.1], [0.42, 12.9, 0.1], 0.1),
    tube([-0.62, 12.55, 0.12], [0.62, 12.55, 0.12], 0.12, 0.03),
    sym(path([[0.42, 12.35, 0.1], [0.38, 12.0, 0.2], [0.15, 11.85, 0.15]], 0.06)),
    box(0, 12.6, 0.2, 0.2, 0.24, 0.16, 0.05)
);
const pelvis = union(
    smooth(0.18, box(0, 10.0, -0.2, 0.55, 0.3, 0.42, 0.12), sym(rod([0.4, 10.15, -0.25], [1.05, 10.35, -0.1], 0.24, 0.2)), sym(rod([1.05, 10.35, -0.1], [0.95, 9.65, 0.0], 0.2, 0.22)), rod([0, 9.9, 0.1], [0, 9.45, 0.15], 0.28, 0.2)),
    sym(joint(1.0, 9.55, 0.0, 0.36, 0.24)),
    sym(piston([0.3, 10.2, 0.25], [0.95, 10.05, 0.35], 0.09)),
    tube([0, 10.2, -0.42], [0, 10.55, -0.42], 0.3, 0.05),
    sym(ring(0.42, 10.0, 0.26, 2, 0.12, 0.035))
);

/* ---------- Extremidades del lado +X ---------- */
const upperArm = union(
    rod([2.12, 14.65, -0.05], [2.22, 12.2, -0.08], 0.19, 0.15),
    smooth(0.15, rod([2.12, 14.45, -0.05], [2.16, 13.7, -0.05], 0.27, 0.2), ellipsoid(2.14, 14.2, 0.1, 0.27, 0.45, 0.25)),
    piston([2.08, 14.3, 0.27], [2.2, 12.3, 0.17], 0.11),
    piston([2.16, 14.25, -0.35], [2.24, 12.35, -0.3], 0.11),
    piston([2.4, 14.2, -0.05], [2.42, 12.45, -0.08], 0.08),
    joint(2.24, 12.02, -0.08, 0.27, 0.26),
    ring(2.18, 13.35, -0.07, 1, 0.2, 0.05)
);
const forearm = union(
    rod([2.14, 11.85, -0.04], [2.2, 9.65, 0.14], 0.12, 0.1),
    rod([2.36, 11.85, -0.06], [2.42, 9.65, 0.12], 0.13, 0.1),
    smooth(0.14, ellipsoid(2.27, 11.3, 0.02, 0.29, 0.55, 0.27), ellipsoid(2.3, 10.75, 0.07, 0.24, 0.55, 0.22)),
    piston([2.26, 11.7, 0.28], [2.3, 9.75, 0.34], 0.085),
    piston([2.28, 11.65, -0.28], [2.32, 9.75, -0.08], 0.085),
    tube([2.31, 9.55, 0.13], [2.31, 9.8, 0.13], 0.23, 0.05),
    ring(2.3, 10.2, 0.1, 1, 0.24, 0.04)
);
const finger = (x, z, len, spread, bend = 0) => {
    const a = [x, 8.85, z], b = [x + spread * 0.35, 8.85 - len * 0.42, z + 0.05 + bend], c = [x + spread * 0.6, 8.85 - len * 0.76, z + 0.13 + bend], d = [x + spread * 0.7, 8.85 - len, z + 0.24 + bend];
    return union(rod(a, b, 0.062, 0.055), rod(b, c, 0.052, 0.046), rod(c, d, 0.044, 0.026), sphere(...a, 0.085), sphere(...b, 0.076), sphere(...c, 0.064));
};
const hand = union(
    smooth(0.08, box(2.32, 9.1, 0.18, 0.12, 0.26, 0.27, 0.06), tube([2.31, 9.3, 0.13], [2.31, 9.55, 0.13], 0.15, 0.03)),
    ...[-0.02, 0.12, 0.26, 0.4].map((z, i) => rod([2.4, 9.3, 0.08 + i * 0.07], [2.36, 8.88, z], 0.04)),
    finger(2.34, 0.4, 0.8, 0.02),
    finger(2.36, 0.26, 0.9, 0.04),
    finger(2.36, 0.12, 0.84, 0.04),
    finger(2.34, -0.02, 0.68, 0.02),
    rod([2.24, 9.15, 0.36], [2.12, 8.9, 0.55], 0.07, 0.06),
    rod([2.12, 8.9, 0.55], [2.1, 8.62, 0.64], 0.055, 0.035),
    sphere(2.12, 8.9, 0.55, 0.078)
);
const thigh = union(
    rod([1.02, 9.4, 0.0], [1.0, 5.65, 0.05], 0.23, 0.2),
    smooth(0.2, ellipsoid(1.05, 8.5, 0.05, 0.36, 0.75, 0.36), rod([1.04, 8.2, 0.05], [1.0, 6.9, 0.06], 0.28, 0.2)),
    piston([0.82, 9.2, 0.32], [0.86, 6.0, 0.3], 0.14),
    piston([1.26, 9.15, 0.24], [1.2, 6.0, 0.26], 0.14),
    piston([1.04, 9.0, -0.38], [1.0, 5.95, -0.26], 0.15),
    joint(1.0, 5.4, 0.05, 0.36, 0.33),
    ellipsoid(1.0, 5.5, 0.38, 0.24, 0.34, 0.12),
    ring(1.01, 7.4, 0.05, 1, 0.27, 0.06)
);
const shin = union(
    rod([1.0, 5.2, 0.02], [1.0, 1.15, -0.1], 0.2, 0.15),
    smooth(0.16, ellipsoid(1.0, 4.35, 0.16, 0.28, 0.75, 0.2), ellipsoid(1.0, 3.5, 0.08, 0.22, 0.8, 0.18)),
    piston([0.78, 5.05, -0.18], [0.84, 1.35, -0.28], 0.13),
    piston([1.22, 5.05, -0.18], [1.16, 1.35, -0.28], 0.13),
    piston([1.0, 2.6, 0.2], [1.0, 1.2, 0.22], 0.08),
    joint(1.0, 0.98, -0.08, 0.24, 0.27),
    ring(1.0, 2.6, -0.04, 1, 0.23, 0.05)
);
const foot = union(
    smooth(0.15, rod([1.0, 0.72, -0.1], [1.0, 0.36, 0.55], 0.2, 0.15), box(1.0, 0.22, -0.42, 0.24, 0.2, 0.24, 0.08), box(1.0, 0.24, 0.35, 0.32, 0.14, 0.5, 0.08)),
    ...[-0.24, -0.08, 0.08, 0.24].map((k) => union(rod([1.0 + k, 0.24, 0.8], [1.0 + k * 1.15, 0.13, 1.28 - abs(k) * 0.5], 0.085, 0.065), sphere(1.0 + k, 0.25, 0.8, 0.1))),
    piston([0.82, 0.85, 0.05], [0.8, 0.35, 0.6], 0.06),
    piston([1.18, 0.85, 0.05], [1.2, 0.35, 0.6], 0.06),
    box(1.0, 0.045, 0.1, 0.3, 0.045, 0.72, 0.03)
);

/* ---------- Armamento de otros modelos (sustituyen al antebrazo derecho) ---------- */
const barrels = (cx, cz, r, n, a, b, w) => union(...Array.from({ length: n }, (_, i) => cut(tube([cx + r * cos((i / n) * 2 * PI), a, cz + r * sin((i / n) * 2 * PI)], [cx + r * cos((i / n) * 2 * PI), b, cz + r * sin((i / n) * 2 * PI)], w), rod([cx + r * cos((i / n) * 2 * PI), b - 0.1, cz + r * sin((i / n) * 2 * PI)], [cx + r * cos((i / n) * 2 * PI), b + 0.5, cz + r * sin((i / n) * 2 * PI)], w * 0.6))));
const minigun = union(
    tube([2.3, 10.9, 0.05], [2.3, 11.8, 0.0], 0.42, 0.08),
    box(2.3, 11.2, -0.42, 0.24, 0.5, 0.2, 0.06),
    barrels(2.3, 0.05, 0.22, 6, 8.3, 10.95, 0.085),
    tube([2.3, 8.75, 0.05], [2.3, 8.95, 0.05], 0.36, 0.03),
    tube([2.3, 9.9, 0.05], [2.3, 10.1, 0.05], 0.36, 0.03),
    path([[2.3, 11.4, -0.6], [2.5, 12.1, -0.9], [2.2, 12.9, -0.8]], 0.1)
);
const plasma = union(
    smooth(0.2, tube([2.3, 10.6, 0.05], [2.3, 11.85, 0.0], 0.36, 0.1), ellipsoid(2.3, 10.9, 0.15, 0.36, 0.7, 0.42)),
    cut(tube([2.3, 9.2, 0.05], [2.3, 10.8, 0.05], 0.27, 0.04), tube([2.3, 9.0, 0.05], [2.3, 9.8, 0.05], 0.17, 0.02)),
    ...[9.35, 9.65, 9.95, 10.25].map((y) => ring(2.3, y, 0.05, 1, 0.3, 0.05)),
    ...[0, 2.1, 4.2].map((a) => rod([2.3 + 0.36 * cos(a), 10.7, 0.05 + 0.36 * sin(a)], [2.3 + 0.24 * cos(a), 8.75, 0.05 + 0.24 * sin(a)], 0.07, 0.03)),
    sphere(2.3, 9.75, 0.05, 0.13)
);

// f, resolución de rejilla, ¿tiene gemela en el lado izquierdo?
const h = (f) => at(f, HEAD, 1.14);
const PARTS = {
    skull: [h(skull), 0.025],
    jaw: [h(jaw), 0.026],
    eye: [h(eyeL), 0.018, true],
    plate: [h(union(plate, plateBolts)), 0.017],
    cpu: [h(cpu), 0.0085],
    ram: [h(ram), 0.0085],
    neck: [neck, 0.045],
    spine: [spine, 0.055],
    chest: [chest, 0.044],
    shoulders: [shoulders, 0.06],
    cell: [cell, 0.035],
    pump: [pump, 0.04],
    pelvis: [pelvis, 0.05],
    upperArm: [upperArm, 0.045, true],
    forearm: [forearm, 0.042, true],
    hand: [hand, 0.03, true],
    thigh: [thigh, 0.055, true],
    shin: [shin, 0.052, true],
    foot: [foot, 0.042, true],
    minigun: [minigun, 0.045],
    plasma: [plasma, 0.045]
};

/* ---------- Superficie: «surface nets» ---------- */
function bounds(f) {
    // Barrido grueso para acotar la pieza
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const s = 0.16;
    for (let x = -3; x <= 3; x += s) for (let y = -0.3; y <= 19; y += s) for (let z = -2; z <= 2.4; z += s) {
        if (f(x, y, z) < s) [x, y, z].forEach((v, i) => { lo[i] = min(lo[i], v); hi[i] = max(hi[i], v); });
    }
    return [lo.map((v) => v - s), hi.map((v) => v + s)];
}
function polygonise(f, s) {
    const [lo, hi] = bounds(f);
    const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / s) + 2);
    const grid = new Float32Array(nx * ny * nz);
    const id = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grid[id(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
    const vert = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [], index = [];
    const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const v = C.map(([a, b, c]) => grid[id(i + a, j + b, k + c)]);
        let n = 0, px = 0, py = 0, pz = 0;
        for (const [a, b] of E) {
            if (v[a] < 0 === v[b] < 0) continue;
            const t = v[a] / (v[a] - v[b]);
            px += C[a][0] + t * (C[b][0] - C[a][0]);
            py += C[a][1] + t * (C[b][1] - C[a][1]);
            pz += C[a][2] + t * (C[b][2] - C[a][2]);
            n++;
        }
        if (!n) continue;
        vert[id(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + px / n) * s, lo[1] + (j + py / n) * s, lo[2] + (k + pz / n) * s);
    }
    const quad = (a, b, c, d, flip) => (flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d));
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const d = grid[id(i, j, k)] < 0;
        if (d !== grid[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !d);
        if (d !== grid[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !d);
        if (d !== grid[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !d);
    }
    // Normales: gradiente exacto del campo
    const nor = new Float32Array(pos.length);
    const e = s * 0.4;
    for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
        const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
        const l = hypot(...g) || 1;
        for (let a = 0; a < 3; a++) nor[i + a] = g[a] / l;
    }
    return { pos, nor, index };
}

/* ---------- GLB con posiciones y normales cuantizadas ---------- */
const chunks = [];
let offset = 0;
const gltf = { asset: { version: '2.0', generator: 'skynet build-models' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{}] };
function view(array, target, byteStride) {
    const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const pad = (4 - (data.length % 4)) % 4;
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target, ...(byteStride ? { byteStride } : {}) });
    chunks.push(data, Buffer.alloc(pad));
    offset += data.length + pad;
    return gltf.bufferViews.length - 1;
}
const only = process.argv.slice(2);
let triangles = 0;
for (const [name, [f, step, paired]] of Object.entries(PARTS)) {
    if (only.length && !only.includes(name)) continue;
    const { pos, nor, index } = polygonise(f, step);
    const n = pos.length / 3;
    const lo = [0, 1, 2].map((a) => pos.reduce((m, v, i) => (i % 3 === a ? min(m, v) : m), Infinity));
    const hi = [0, 1, 2].map((a) => pos.reduce((m, v, i) => (i % 3 === a ? max(m, v) : m), -Infinity));
    const mid = lo.map((v, a) => (v + hi[a]) / 2);
    const scale = max(...lo.map((v, a) => (hi[a] - v) / 2)) / 32767;
    const P = new Int16Array(n * 4), N = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
        P[i * 4 + a] = Math.round((pos[i * 3 + a] - mid[a]) / scale);
        N[i * 4 + a] = Math.round(nor[i * 3 + a] * 127);
    }
    const I = n > 65535 ? new Uint32Array(index) : new Uint16Array(index);
    const ext = [0, 1, 2].map((a) => { const v = Math.round((hi[a] - mid[a]) / scale); return v; });
    const p = gltf.accessors.push({ bufferView: view(P, 34962, 8), componentType: 5122, count: n, type: 'VEC3', min: ext.map((v) => -v), max: ext }) - 1;
    const q = gltf.accessors.push({ bufferView: view(N, 34962, 4), componentType: 5120, normalized: true, count: n, type: 'VEC3' }) - 1;
    const r = gltf.accessors.push({ bufferView: view(I, 34963), componentType: n > 65535 ? 5125 : 5123, count: I.length, type: 'SCALAR' }) - 1;
    const mesh = gltf.meshes.push({ name, primitives: [{ attributes: { POSITION: p, NORMAL: q }, indices: r }] }) - 1;
    gltf.nodes.push({ name: paired ? `${name}L` : name, mesh, translation: mid, scale: [scale, scale, scale] });
    if (paired) gltf.nodes.push({ name: `${name}R`, mesh, translation: [-mid[0], mid[1], mid[2]], scale: [-scale, scale, scale] });
    triangles += I.length / 3;
    console.log(name.padEnd(10), String(I.length / 3).padStart(7), 'tri');
}
gltf.scenes[0].nodes = gltf.nodes.map((_, i) => i);
gltf.buffers[0].byteLength = offset;
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(20);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + offset, 8);
head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
const bin = Buffer.alloc(8);
bin.writeUInt32LE(offset, 0); bin.writeUInt32LE(0x004e4942, 4);
const out = process.env.OUT ?? 'public/models/endo.glb';
writeFileSync(out, Buffer.concat([head, json, bin, ...chunks]));
console.log(out, Math.round((28 + json.length + offset) / 1024), 'KB,', triangles, 'triángulos');
