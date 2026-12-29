// Reparte la silueta de una persona en zonas y calcula la rejilla de cada una.
// Entran los 33 puntos de postura de MediaPipe y la máscara de la figura; sin navegador, con pruebas.

export const ZONES = ['head', 'torso', 'arms', 'pelvis', 'legs'];
// Partes dibujadas: zona a la que pertenecen, filas y columnas de la rejilla
export const PARTS = {
    head: { zone: 'head', rows: 7, cols: 6 },
    torso: { zone: 'torso', rows: 9, cols: 8 },
    armL: { zone: 'arms', rows: 6, cols: 4 }, foreL: { zone: 'arms', rows: 6, cols: 4 },
    armR: { zone: 'arms', rows: 6, cols: 4 }, foreR: { zone: 'arms', rows: 6, cols: 4 },
    pelvis: { zone: 'pelvis', rows: 4, cols: 8 },
    thighL: { zone: 'legs', rows: 7, cols: 4 }, shinL: { zone: 'legs', rows: 7, cols: 4 },
    thighR: { zone: 'legs', rows: 7, cols: 4 }, shinR: { zone: 'legs', rows: 7, cols: 4 }
};
const LIMBS = [['armL', 11, 13], ['foreL', 13, 15], ['armR', 12, 14], ['foreR', 14, 16], ['thighL', 23, 25], ['shinL', 25, 27], ['thighR', 24, 26], ['shinR', 26, 28]];

const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Devuelve { parte: [{ a, b, on }] }: los dos bordes de cada fila, en 0-1. `on` es falso donde no hay figura
// `before` es la anterior: a una parte que ya se veía se le exige menos para seguir
export function meshOf(points, { data, width, height }, before) {
    const seen = (i, id) => (points[i].visibility ?? 1) > (before && (!id || before[id]) ? 0.25 : 0.5);
    if (!seen(11) && !seen(12)) return null;
    const p = points.map((q) => ({ x: q.x * width, y: q.y * height }));
    const inside = (x, y) => {
        const cx = Math.round(x), cy = Math.round(y);
        return cx >= 0 && cy >= 0 && cx < width && cy < height && data[cy * width + cx] > 0.5;
    };
    // Del centro hacia fuera hasta salir de la figura. Si no sale, es que toca otra parte del cuerpo: ancho normal
    const edge = (c, nx, ny, usual, most) => {
        for (let d = 1; d <= most; d++) if (!inside(c.x + nx * d, c.y + ny * d)) return d;
        return usual;
    };
    const strip = (id, from, to, usual, most) => {
        const { rows } = PARTS[id], long = dist(from, to);
        if (long < 4) return null;
        const nx = -(to.y - from.y) / long, ny = (to.x - from.x) / long;
        return Array.from({ length: rows }, (_, i) => {
            const t = i / (rows - 1), c = mix(from, to, t), on = inside(c.x, c.y), left = edge(c, nx, ny, usual(t), most(t)), right = edge(c, -nx, -ny, usual(t), most(t));
            const out = (d) => ({ x: (c.x + nx * d) / width, y: (c.y + ny * d) / height });
            return { a: out(left), b: out(-right), on };
        });
    };

    const neck = mix(p[11], p[12], 0.5), hips = mix(p[23], p[24], 0.5), wide = dist(p[11], p[12]), trunk = dist(neck, hips);
    const size = Math.max(wide, trunk * 0.55); // de perfil los hombros se juntan
    const mesh = {};

    // Cabeza: de la barbilla a donde acabe la figura por arriba, siguiendo su inclinación
    if (seen(0, 'head')) {
        const eyes = mix(p[2], p[5], 0.5), mouth = mix(p[9], p[10], 0.5), face = Math.max(dist(eyes, mouth), size * 0.1);
        const long = dist(eyes, mouth) || 1, ux = (eyes.x - mouth.x) / long, uy = (eyes.y - mouth.y) / long;
        const go = (from, d) => ({ x: from.x + ux * d, y: from.y + uy * d });
        let top = 0;
        while (top < face * 2.6 && inside(eyes.x + ux * (top + 1), eyes.y + uy * (top + 1))) top++;
        mesh.head = strip('head', go(eyes, Math.max(top * 0.94, face)), go(mouth, -face * 0.7), () => face * 1.2, () => face * 1.9);
    }
    // Torso y pelvis comparten eje. Los límites dejan fuera los brazos pegados al cuerpo
    const at = (t) => mix(neck, hips, t), girth = (t) => size * (0.56 - 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))));
    mesh.torso = strip('torso', at(-0.03), at(0.84), (t) => girth(t), (t) => girth(t) * 1.12);
    if (seen(23, 'pelvis') || seen(24, 'pelvis')) mesh.pelvis = strip('pelvis', at(0.88), at(1.16), () => size * 0.48, () => size * 0.6);
    for (const [id, i, j] of LIMBS) {
        if (!seen(i, id) || !seen(j, id)) continue;
        const leg = PARTS[id].zone === 'legs', base = size * (leg ? 0.23 : 0.15), thin = (t) => base * (id.startsWith('shin') || id.startsWith('fore') ? 0.85 - 0.2 * t : 1 - 0.12 * t);
        // El muslo empieza bajo la pelvis y el brazo, algo por debajo del hombro
        mesh[id] = strip(id, mix(p[i], p[j], id.startsWith('thigh') ? 0.2 : id.startsWith('arm') ? 0.08 : 0.04), mix(p[i], p[j], 0.97), thin, (t) => thin(t) * 1.7);
    }
    for (const id of Object.keys(mesh)) if (!mesh[id]?.some((row, i) => row.on && mesh[id][i + 1]?.on)) delete mesh[id];
    return Object.keys(mesh).length ? mesh : null;
}

// Parte de cada zona que se ve, de 0 a 1. Recibe lo que devuelve la memoria
export function coverOf(mesh) {
    const total = {}, seen = {};
    for (const [id, { zone, rows }] of Object.entries(PARTS)) {
        total[zone] = (total[zone] ?? 0) + rows;
        seen[zone] = (seen[zone] ?? 0) + (mesh[id]?.rows.filter((row) => row.on).length ?? 0);
    }
    return Object.fromEntries(ZONES.map((zone) => [zone, seen[zone] / total[zone]]));
}

// Memoria de la rejilla. Un análisis suelto falla a menudo (un punto dudoso, un hueco en la silueta):
// cada parte y cada fila aguantan un tiempo sin verse, acompañan al cuerpo y se apagan poco a poco.
const HOLD = 900, STAY = 5000, IN = 260, OUT = 500; // ms
export function createMemory() {
    const parts = {};
    let pinned = null;
    // Devuelve { parte: { rows: [{ a, b, on }], alpha } } con lo que toca dibujar
    // `person`: se sigue viendo a alguien aunque falle el cuerpo, y entonces se espera más.
    // `anchor`: centro de su cara, para que la malla la siga mientras tanto
    return (mesh, now, ms, { person = false, anchor = null } = {}) => {
        const k = 1 - Math.exp(-ms / 70), shift = { x: 0, y: 0 }, hold = person && !mesh ? STAY : HOLD;
        // Cuánto se ha movido lo que sí se ve, para llevar consigo lo que falta
        const middle = (rows) => rows.reduce((m, { a, b }) => ({ x: m.x + (a.x + b.x) / 2 / rows.length, y: m.y + (a.y + b.y) / 2 / rows.length }), { x: 0, y: 0 });
        const guide = ['torso', 'head'].find((id) => mesh?.[id] && parts[id]);
        if (guide) {
            const from = middle(parts[guide].rows), to = middle(mesh[guide]);
            Object.assign(shift, { x: (to.x - from.x) * k, y: (to.y - from.y) * k });
        }
        if (!anchor) pinned = null;
        else {
            const next = pinned ? mix(pinned, anchor, k) : anchor;
            if (!mesh && pinned) Object.assign(shift, { x: next.x - pinned.x, y: next.y - pinned.y });
            pinned = next;
        }
        const carry = (p) => ({ x: p.x + shift.x, y: p.y + shift.y });
        for (const id of Object.keys(PARTS)) {
            const goal = mesh?.[id];
            if (!goal && !parts[id]) continue;
            const part = (parts[id] ??= { rows: goal.map((row) => ({ ...row, last: row.on ? now : -Infinity })), alpha: 0, last: now });
            if (goal) part.last = now;
            part.rows = part.rows.map((old, i) => {
                const row = goal?.[i];
                if (!row?.on) return { ...old, a: carry(old.a), b: carry(old.b), on: now - old.last < hold };
                const first = old.last === -Infinity;
                return { a: first ? row.a : mix(old.a, row.a, k), b: first ? row.b : mix(old.b, row.b, k), on: true, last: now };
            });
            part.alpha = Math.min(1, Math.max(0, part.alpha + (now - part.last < hold ? ms / IN : -ms / OUT)));
            if (!part.alpha) delete parts[id];
        }
        return parts;
    };
}
