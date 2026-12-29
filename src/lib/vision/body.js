// Reparte la silueta de una persona en zonas y calcula la rejilla de cada una.
// Entran los 33 puntos de postura de MediaPipe y la máscara de la figura; sin navegador, con pruebas.

export const ZONES = ['head', 'torso', 'arms', 'pelvis', 'legs'];
// Partes dibujadas: zona a la que pertenecen, filas y columnas de la rejilla
export const PARTS = {
    head: { zone: 'head', rows: 11, cols: 7 },
    torso: { zone: 'torso', rows: 11, cols: 9 },
    armL: { zone: 'arms', rows: 8, cols: 5 }, foreL: { zone: 'arms', rows: 8, cols: 5 },
    armR: { zone: 'arms', rows: 8, cols: 5 }, foreR: { zone: 'arms', rows: 8, cols: 5 },
    pelvis: { zone: 'pelvis', rows: 5, cols: 9 },
    thighL: { zone: 'legs', rows: 9, cols: 5 }, shinL: { zone: 'legs', rows: 9, cols: 5 },
    thighR: { zone: 'legs', rows: 9, cols: 5 }, shinR: { zone: 'legs', rows: 9, cols: 5 }
};

const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const unit = (v) => {
    const long = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / long, y: v.y / long };
};
// Dirección de las filas: perpendicular al hueso que va de a hasta b
const across = (a, b) => unit({ x: a.y - b.y, y: b.x - a.x });
// Distancia de un punto a un hueso
const off = (q, [a, b]) => {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.min(1, Math.max(0, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t);
};

// Devuelve { parte: [{ a, b, on }] }: los dos bordes de cada fila, en 0-1. `on` es falso donde no hay figura.
// Cada parte llega hasta el contorno de la figura y, donde toca a otra, hasta el límite entre ambas.
// `before` es la anterior: a una parte que ya se veía se le exige menos para seguir
export function meshOf(points, { data, width, height }, before) {
    const seen = (i, id) => (points[i].visibility ?? 1) > (before && (!id || before[id]) ? 0.25 : 0.5);
    if (!seen(11) && !seen(12)) return null;
    const p = points.map((q) => ({ x: q.x * width, y: q.y * height }));
    const value = (x, y) => {
        const cx = Math.round(x), cy = Math.round(y);
        return cx >= 0 && cy >= 0 && cx < width && cy < height ? data[cy * width + cx] : 0;
    };
    // Del centro hacia fuera: distancia al contorno, o a otra parte si `other` lo dice; null si no aparece antes de `most`
    const reach = (c, n, most, other) => {
        let old = 1;
        for (let d = 1; d <= most; d++) {
            const q = { x: c.x + n.x * d, y: c.y + n.y * d }, v = value(q.x, q.y);
            if (v <= 0.5) return d - 1 + Math.min(1, (old - 0.5) / (old - v || 1));
            if (other?.(q, d)) return d;
            old = v;
        }
        return null;
    };
    // lines: [{ c, n, usual, most }] centro, dirección, medio ancho normal y máximo de cada fila
    const strip = (lines, other) => {
        const rows = lines.map(({ c, n, usual, most }) => {
            // Si el hueso cae un poco fuera de la figura, se busca su centro al lado
            let on = value(c.x, c.y) > 0.5;
            for (let d = 1; !on && d < usual * 0.8; d++) for (const side of [d, -d]) {
                const q = { x: c.x + n.x * side, y: c.y + n.y * side };
                if (on || value(q.x, q.y) <= 0.5) continue;
                on = true;
                c = q;
            }
            const back = { x: -n.x, y: -n.y };
            return { c, n, usual, on, l: on ? reach(c, n, most, other) : null, r: on ? reach(c, back, most, other) : null };
        });
        // Sin borde a la vista (un brazo delante del torso), vale el del otro lado o lo que mide en las demás filas
        const known = rows.flatMap(({ l, r, usual }) => [l, r].filter((d) => d !== null).map((d) => d / usual));
        const typical = known.length ? Math.min(1.25, known.reduce((a, b) => a + b, 0) / known.length) : 1;
        const sides = rows.map(({ l, r, usual }) => {
            const guess = (own, twin) => own ?? Math.min(twin ?? Infinity, usual * (twin === null ? typical : 1.3));
            return [guess(l, r), guess(r, l)];
        });
        return rows.map(({ c, n, on }, i) => {
            // Un pelín de suavizado entre filas vecinas quita dientes sin perder la forma
            const soft = (k) => {
                const prev = rows[i - 1]?.on ? sides[i - 1][k] : sides[i][k], next = rows[i + 1]?.on ? sides[i + 1][k] : sides[i][k];
                return i && i < rows.length - 1 ? prev * 0.2 + sides[i][k] * 0.6 + next * 0.2 : sides[i][k];
            };
            const at = (d) => ({ x: (c.x + n.x * d) / width, y: (c.y + n.y * d) / height });
            return { a: at(soft(0)), b: at(-soft(1)), on };
        });
    };

    const neck = mix(p[11], p[12], 0.5), hips = mix(p[23], p[24], 0.5), wide = dist(p[11], p[12]), trunk = dist(neck, hips);
    const size = Math.max(wide, trunk * 0.55); // de perfil los hombros se juntan
    if (size < 8) return null;
    const mesh = {};

    // Brazos y piernas: dos huesos que se doblan en una articulación. En ella comparten fila, sin hueco entre ambos
    const limb = ([up, low], [i, j, k], first, base, start, other) => {
        const top = seen(i, up) && seen(j, up), bottom = seen(j, low) && seen(k, low);
        const n1 = across(p[i], p[j]), n2 = across(p[j], p[k]), bent = n1.x * n2.x + n1.y * n2.y;
        const joint = top && bottom && bent > 0.2 ? unit({ x: n1.x + n2.x, y: n1.y + n2.y }) : null;
        const lines = (id, from, to, own, t0, t1, ends, w0, w1) => Array.from({ length: PARTS[id].rows }, (_, r) => {
            const t = r / (PARTS[id].rows - 1), usual = base * (w0 + (w1 - w0) * t);
            const [n, pull] = t < 0.5 ? [ends[0], Math.max(0, 1 - t / 0.35)] : [ends[1], Math.max(0, 1 - (1 - t) / 0.35)];
            return { c: mix(from, to, t0 + (t1 - t0) * t), n: n ? unit(mix(own, n, pull)) : own, usual, most: usual * 1.9 };
        });
        if (top && dist(p[i], p[j]) > 4) mesh[up] = strip(lines(up, p[i], p[j], n1, start, 1, [first, joint], 1, 0.85), other);
        if (bottom && dist(p[j], p[k]) > 4) mesh[low] = strip(lines(low, p[j], p[k], n2, 0, 1, [joint, null], 0.85, 0.6), other);
    };
    const limits = [];
    for (const [side, i, j, k] of [['L', 11, 13, 15], ['R', 12, 14, 16]]) {
        limb([`arm${side}`, `fore${side}`], [i, j, k], null, size * 0.16, -0.12);
        for (const [id, from, to] of [[`arm${side}`, i, j], [`fore${side}`, j, k]]) {
            if (!mesh[id]) continue;
            // Lo que ocupa de verdad: sirve de límite al torso y a la pelvis
            const rows = mesh[id].filter((row) => row.on), half = rows.reduce((sum, { a, b }) => sum + Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) / 2, 0) / (rows.length || 1);
            if (rows.length) limits.push([[p[from], p[to]], half * 0.9]);
        }
    }

    // Cabeza y cuello: de los hombros a donde acabe la figura por arriba, siguiendo su inclinación
    if (seen(0, 'head')) {
        const eyes = mix(p[2], p[5], 0.5), mouth = mix(p[9], p[10], 0.5), face = Math.max(dist(eyes, mouth), size * 0.1), up = dist(eyes, mouth) > 1 ? unit({ x: eyes.x - mouth.x, y: eyes.y - mouth.y }) : { x: 0, y: -1 };
        // De perfil los ojos quedan en un lado: el centro de la cabeza lo dan las orejas
        const ears = mix(p[7], p[8], 0.5), slip = seen(7) || seen(8) ? (ears.x - eyes.x) * -up.y + (ears.y - eyes.y) * up.x : 0;
        for (const q of [eyes, mouth]) Object.assign(q, { x: q.x - up.y * slip * 0.85, y: q.y + up.x * slip * 0.85 });
        // Medio ancho de la cabeza. Lo que pase mucho de ahí es la silla o el fondo, no pelo
        const half = Math.max(face * 1.25, seen(7) && seen(8) ? dist(p[7], p[8]) * 0.55 : 0);
        let top = 0;
        while (top < half * 2 && value(eyes.x + up.x * (top + 1), eyes.y + up.y * (top + 1)) > 0.5) top++;
        const crown = top >= half * 2 ? half * 1.45 : Math.max(top - 1, face), chin = { x: mouth.x - up.x * face * 0.75, y: mouth.y - up.y * face * 0.75 }, tip = { x: eyes.x + up.x * crown, y: eyes.y + up.y * crown };
        const base = mix(chin, neck, 0.6), n = across(tip, chin), low = across(chin, base), { rows } = PARTS.head, turn = rows - 4;
        const lines = Array.from({ length: rows }, (_, r) => {
            const under = r > turn, t = under ? (r - turn) / (rows - 1 - turn) : r / turn;
            const round = t < 0.45 ? Math.sqrt(1 - ((0.45 - t) / 0.5) ** 2) : 1 - 0.35 * ((t - 0.45) / 0.55) ** 2, usual = under ? face * 0.9 : half * 1.1 * round;
            return { c: under ? mix(chin, base, t) : mix(tip, chin, t), n: under && n.x * low.x + n.y * low.y > 0 ? unit(mix(n, low, t)) : n, usual, most: under ? face * 1.35 : usual * 1.45 };
        });
        mesh.head = strip(lines);
    }
    // Torso y pelvis comparten eje y la fila de la cintura. A los lados acaban donde empieza un brazo pegado al cuerpo;
    // los brazos que cruzan por delante no los cortan
    const own = across(neck, hips), at = (t) => mix(neck, hips, t);
    const arm = (q, d) => d > size * 0.28 && limits.some(([bone, half]) => off(q, bone) < half);
    const trunkLines = (id, from, to, usual) => Array.from({ length: PARTS[id].rows }, (_, r) => ({ c: at(from + ((to - from) * r) / (PARTS[id].rows - 1)), n: own, usual, most: size * 0.72 }));
    if (trunk > 4) {
        mesh.torso = strip(trunkLines('torso', -0.08, 0.82, size * 0.46), arm);
        if (seen(23, 'pelvis') || seen(24, 'pelvis')) mesh.pelvis = strip(trunkLines('pelvis', 0.82, 1.1, size * 0.46), arm);
    }
    // Piernas: entre ellas manda la más cercana
    const legs = { L: [23, 25, 27], R: [24, 26, 28] };
    for (const [side, twin] of [['L', 'R'], ['R', 'L']]) {
        const bonesOf = ([i, j, k]) => [[p[i], p[j]], [p[j], p[k]]], mine = bonesOf(legs[side]), theirs = seen(legs[twin][1]) ? bonesOf(legs[twin]) : [];
        const other = (q) => theirs.length > 0 && Math.min(...theirs.map((bone) => off(q, bone))) < Math.min(...mine.map((bone) => off(q, bone)));
        const [i, j, k] = legs[side], down = across(p[i], p[j]);
        limb([`thigh${side}`, `shin${side}`], [i, j, k], own.x * down.x + own.y * down.y > 0.5 ? own : null, size * 0.24, Math.min(0.3, (trunk * 0.1) / (dist(p[i], p[j]) || 1)), other);
    }
    for (const id of Object.keys(mesh)) if (!mesh[id].some((row, i) => row.on && mesh[id][i + 1]?.on)) delete mesh[id];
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

// Etapas de la medición, en su orden: de abajo arriba
export const STAGES = { shins: ['shinL', 'shinR'], thighs: ['thighL', 'thighR'], pelvis: ['pelvis'], sleeves: ['foreL', 'foreR', 'armL', 'armR'], torso: ['torso'], head: ['head'] };

// Dice si una parte está ya bien definida: su forma se repite en tres análisis seguidos, aunque la persona se mueva.
// A quien no para quieto no se le espera para siempre
const PATIENCE = 2500; // ms
export function createSettle() {
    const parts = {};
    let checked = null;
    return (mesh, now) => {
        if (mesh !== checked) {
            checked = mesh;
            for (const id of Object.keys(PARTS)) {
                const shape = mesh?.[id]?.map(({ a, b, on }) => (on ? dist(a, b) : 0)), old = parts[id];
                if (!shape) {
                    if (old && now - old.last > HOLD) delete parts[id];
                    else if (old) old.times = 0;
                    continue;
                }
                const total = shape.reduce((sum, wide) => sum + wide, 0), change = old ? shape.reduce((sum, wide, i) => sum + Math.abs(wide - old.shape[i]), 0) / (total || 1) : 1;
                parts[id] = { shape, last: now, since: old?.since ?? now, times: change < 0.18 ? old.times + 1 : 0 };
            }
        }
        return (id) => Boolean(parts[id]) && (parts[id].times >= 2 || now - parts[id].since > PATIENCE);
    };
}

// Entrada de la malla: etapa a etapa, nunca dos juntas. Cada una aparece, parpadea dos veces y desaparece antes de
// la siguiente; al acabar no queda nada en pantalla. Avanza como mucho un paso por fotograma, para que se vea en equipos lentos
const BEATS = [100, 50, 100, 50, 100], GAP = 220, GONE = 2500; // ms: sí, no, sí, no, sí; pausa entre etapas; ausencia para volver a medir
export function createReveal() {
    const done = new Set();
    let stage = null, step = 0, since = 0, rest = 0, last = -Infinity;
    // `ready` dice si una etapa está bien definida. `began` solo tiene valor en el fotograma en que aparece
    return (visible, ready, now) => {
        if (visible.length) last = now;
        else if (now - last > GONE) done.clear();
        let began = null;
        if (stage && !visible.includes(stage)) stage = null;
        if (stage && now - since >= BEATS[step]) {
            step++;
            since = now;
            if (step === BEATS.length) {
                done.add(stage);
                stage = null;
                rest = now + GAP;
            }
        } else if (!stage && now >= rest) {
            const next = Object.keys(STAGES).find((id) => visible.includes(id) && !done.has(id));
            if (next && ready(next)) {
                stage = began = next;
                [step, since] = [0, now];
            }
        }
        return { stage, lit: stage !== null && step % 2 === 0, began, done, pending: visible.some((id) => !done.has(id)) };
    };
}
