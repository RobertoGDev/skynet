import { KINDS, SIGNS, THINGS, isMachine, nameOf } from '../../lib/vision/catalog.js';
import { LEVELS } from '../../lib/vision/threat.js';
import { HUMAN, believe } from '../../lib/vision/trust.js';
import { place } from './film';
import { createLog } from '../../lib/vision/log.js';
import { createGrid } from './grid';
import { createJournal } from './journal';

const INK = '#ffe9e4', HOT = '#ff5a45', DIM = 'rgb(255 176 160 / 0.8)', BACK = 'rgb(18 0 0 / 0.62)';
const TIPS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const OPS = ['LDA', 'STA', 'JSR', 'CMP', 'BNE', 'ADC', 'ROL', 'EOR', 'BEQ', 'TAX', 'PHA', 'RTS'];
const hex = (n, size) => (n >>> 0).toString(16).toUpperCase().padStart(size, '0').slice(-size);

// Suma de control real (CRC-32) de una miniatura de la imagen
export function crc(bytes) {
    let c = -1;
    for (let i = 0; i < bytes.length; i += 4) {
        c ^= bytes[i];
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return hex(~c, 8);
}

// La misma suma, por cuadrantes: arriba izquierda y derecha, abajo izquierda y derecha
export function sectors(bytes, w, h) {
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => {
        const part = [];
        for (let y = (j * h) / 2; y < ((j + 1) * h) / 2; y++) part.push(...bytes.subarray((y * w + (i * w) / 2) * 4, (y * w + ((i + 1) * w) / 2) * 4));
        return crc(part).slice(-4);
    });
}

// Distancia por el ancho de la cara: unos 15 cm vistos con una cámara de 60 grados
const metres = (face) => 0.15 / (2 * Math.tan(Math.PI / 6) * Math.max(face.box.w, 0.01));

export function createHud(canvas, language, x) {
    const g = canvas.getContext('2d');
    const tracks = new Map(); // objetos seguidos: suaviza el recuadro y recuerda desde cuándo se ven
    const grid = createGrid(g), journal = createJournal(language), logs = {}, aim = { x: 0, y: 0, id: null, since: 0 };
    let serial = 0, listed = null, feed = [], fed = 0, whole = false;
    const number = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    const font = (px, bold) => (g.font = `${bold ? 700 : 500} ${px}px Saira, sans-serif`);
    const write = (text, px, x0, y0, { color = INK, align = 'left', bold, back } = {}) => {
        font(px, bold);
        g.textAlign = align;
        if (back) {
            const wide = g.measureText(text).width, left = align === 'right' ? x0 - wide : align === 'center' ? x0 - wide / 2 : x0;
            g.fillStyle = back;
            g.fillRect(left - px * 0.4, y0 - px * 1.02, wide + px * 0.8, px * 1.4);
        }
        g.fillStyle = color;
        g.fillText(text, x0, y0);
    };
    // Rótulo macizo que dice de un vistazo qué es: claro para los humanos y rojo para las máquinas
    const tag = (text, px, x0, y0, back, w, pad) => {
        font(px, true);
        const left = Math.max(pad, Math.min(x0, w - pad - g.measureText(text).width - px * 0.4));
        write(text, px, left, y0, { color: '#1c0000', bold: true, back });
        return left;
    };
    const fit = (text, wide) => {
        const rows = [];
        let row = '';
        for (const word of text.split(' ')) {
            const next = row ? `${row} ${word}` : word;
            if (row && g.measureText(next).width > wide) {
                rows.push(row);
                row = word;
            } else row = next;
        }
        return [...rows, row];
    };
    const corners = (b, long, thick) => {
        g.lineWidth = thick;
        g.beginPath();
        for (const [cx, cy, sx, sy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]]) {
            g.moveTo(cx + long * sx, cy);
            g.lineTo(cx, cy);
            g.lineTo(cx, cy + long * sy);
        }
        g.stroke();
    };

    function follow(things, now) {
        const free = new Set(tracks.keys()), again = things !== listed; // la misma lista no cuenta dos veces
        listed = things;
        for (const t of things) {
            const cx = t.box.x + t.box.w / 2, cy = t.box.y + t.box.h / 2;
            const id = [...free].find((k) => {
                const o = tracks.get(k);
                return o.label === t.label && Math.hypot(o.box.x + o.box.w / 2 - cx, o.box.y + o.box.h / 2 - cy) < Math.max(t.box.w, t.box.h) * 0.6;
            });
            if (id === undefined) tracks.set(++serial, { ...t, box: { ...t.box }, goal: t.box, since: now, last: now, times: 0, sure: false });
            const o = tracks.get(id ?? serial);
            free.delete(id);
            Object.assign(o, { goal: t.box, score: t.score, last: now, times: o.times + (again ? 1 : 0) });
            // Para aparecer hay que convencer; para seguir basta con menos. Así lo dudoso no entra y sale
            if (!o.sure && believe(t.label, t.score, o.times, isMachine(t.label))) Object.assign(o, { sure: true, since: now });
        }
    }

    return {
        // `fresh`: hay detección nueva. Devuelve los objetos que se acaban de identificar y cómo va la entrada de la malla, para el sonido
        draw({ view, mirror, now, seen, fresh, threat, level, notice, sum, sums, lens, noise, still, floor, live }) {
            const { w, h } = view, k = Math.max(0.78, Math.min(1.35, Math.min(w, h) / 720)), at = place(view, mirror), small = w < 700;
            const pad = (small ? 14 : 28) * k, body = Math.max(12, 14 * k), hot = LEVELS.indexOf(level) >= 2;
            const boxAt = (b) => {
                const [p, q] = [at(b), at({ x: b.x + b.w, y: b.y + b.h })];
                return { x: Math.min(p.x, q.x), y: p.y, w: Math.abs(q.x - p.x), h: q.y - p.y };
            };
            // Lo que siga a un objeto no pisa las lecturas de arriba ni el veredicto de abajo
            const roof = pad + body * (small ? 8.4 : 2), ground = h - floor - body * 8;
            const named = [];
            g.clearRect(0, 0, w, h);
            if (noise) g.translate(Math.round(Math.sin(now * 0.9) * 5), 0); // los textos también tiemblan
            if (fresh) follow(seen.things, now);

            // La malla del cuerpo va debajo de todo lo demás
            const near = seen.faces.reduce((a, f) => (!a || f.box.w > a.w ? f.box : a), null);
            const figure = grid.draw({ body: seen.body, person: near !== null || seen.things.some((t) => t.label === 'person' && t.score > HUMAN), anchor: near && { x: near.x + near.w / 2, y: near.y + near.h / 2 }, now, at, k, still });

            // Objetos: primero se analizan y luego aparece el nombre
            for (const [id, t] of tracks) {
                if (now - t.last > 700) {
                    tracks.delete(id);
                    continue;
                }
                for (const key of ['x', 'y', 'w', 'h']) t.box[key] += (t.goal[key] - t.box[key]) * 0.25;
                if (!t.sure) continue;
                const human = t.label === 'person';
                const b = boxAt(t.box), holds = (p) => p.x > b.x && p.x < b.x + b.w && p.y > b.y - b.h * 0.15 && p.y < b.y + b.h;
                // La cara o la malla ya marcan a ese humano; a los demás, no
                if (human && (seen.faces.some(({ box }) => holds(at({ x: box.x + box.w / 2, y: box.y + box.h / 2 }))) || (figure && holds(figure.crown)))) continue;
                const machine = isMachine(t.label), rule = THINGS[t.label], weapon = rule?.kind === 'weapon', age = now - t.since;
                g.strokeStyle = weapon ? INK : HOT;
                corners(b, Math.min(b.w, b.h, 90 * k) * 0.22, weapon ? 3 * k : 1.6 * k);
                const ty = Math.max(roof, Math.min(b.y + body * 1.5, ground));
                // En pantallas anchas, el rótulo se aparta de la columna de la izquierda
                let tx = Math.max(!small && ty < pad + body * 27 ? Math.min(pad + body * 18, b.x + b.w * 0.7) : pad, Math.min(b.x + 6 * k, w - 170 * k));
                if (age < 750) {
                    write(`${x.scan} ${still ? '' : hex(now * 7919 + id * 104729, 4)}`, body * 0.9, tx, ty, { color: DIM, back: BACK });
                    continue;
                }
                if (!t.named) {
                    t.named = true;
                    named.push(t.label);
                }
                const kinds = KINDS[language] ?? KINDS.es, name = nameOf(t.label, language);
                if (human || machine) tx = tag((human ? kinds.human : `${kinds.ally}: ${name}`).toUpperCase(), body * 1.1, tx, ty, human ? INK : HOT, w, pad);
                else write(name.toUpperCase(), body * 1.1, tx, ty, { bold: true, back: BACK });
                write(`${human || machine ? x.match : kinds[rule?.kind ?? 'item']} ${Math.round(t.score * 100)}%`, body * 0.88, tx, ty + body * 1.45, { color: weapon ? INK : DIM, back: BACK });
                const note = rule?.kind === 'obstacle' && t.box.w * t.box.h > 0.3 ? x.obstacle : rule?.note?.[language === 'en' ? 1 : 0];
                if (note) write(note, body * 0.88, tx, ty + body * 2.8, { color: INK, back: BACK });
            }

            // Caras: malla de puntos y encuadre del objetivo principal
            const target = seen.faces.reduce((a, f) => (!a || f.box.w > a.box.w ? f : a), null);
            for (const face of seen.faces) {
                g.fillStyle = 'rgb(255 214 204 / 0.6)';
                for (let i = 0; i < face.points.length; i += 5) {
                    const p = at(face.points[i]);
                    g.fillRect(p.x - 0.8, p.y - 0.8, 1.7, 1.7);
                }
                const b = boxAt(face.box), grow = b.w * 0.16, frame = { x: b.x - grow, y: b.y - grow, w: b.w + grow * 2, h: b.h + grow * 2 };
                g.strokeStyle = face === target ? INK : HOT;
                corners(frame, frame.w * 0.2, (face === target ? 2.6 : 1.4) * k);
                if (face !== target) continue;
                const r = Math.max(frame.w, frame.h) * 0.62, cx = frame.x + frame.w / 2, cy = frame.y + frame.h / 2, spin = still ? 0 : now / 2400;
                g.strokeStyle = 'rgb(255 120 100 / 0.7)';
                g.lineWidth = 1.4 * k;
                for (let i = 0; i < 4; i++) {
                    g.beginPath();
                    g.arc(cx, cy, r, spin + (i * Math.PI) / 2, spin + (i * Math.PI) / 2 + 0.7);
                    g.stroke();
                }
                tag(`${x.human.toUpperCase()} ≈ ${number.format(metres(face))} m`, body * 1.1, frame.x, Math.max(roof, frame.y - body * 0.7), INK, w, pad);
            }

            // Sin la cara a la vista, el rótulo va sobre la malla
            if (figure && !target) tag(x.human.toUpperCase(), body * 1.1, figure.crown.x - body * 2, Math.max(roof, figure.crown.y - body), INK, w, pad);

            // Manos: esqueleto de la mano y nombre del gesto
            for (const [i, hand] of seen.hands.entries()) {
                const sign = seen.signs.find((s) => s.hands.includes(i)), bad = SIGNS[sign?.id]?.force > 0;
                g.strokeStyle = bad ? INK : 'rgb(255 130 110 / 0.85)';
                g.lineWidth = (bad ? 2.6 : 1.5) * k;
                for (const line of TIPS) {
                    g.beginPath();
                    line.forEach((n, j) => {
                        const p = at(hand.points[n]);
                        if (j) g.lineTo(p.x, p.y);
                        else g.moveTo(p.x, p.y);
                    });
                    g.stroke();
                }
                if (sign && sign.hands[0] === i) {
                    const p = at(hand.points[0]), name = (SIGNS[sign.id][language] ?? SIGNS[sign.id].es).name;
                    font(body, true);
                    const half = g.measureText(name).width / 2 + body;
                    write(name, body, Math.max(half, Math.min(p.x, w - half)), Math.max(roof, Math.min(p.y + body * 1.8, ground)), { align: 'center', bold: true, back: BACK });
                }
            }

            // Medidas que se teclean a los lados de la parte recién medida
            if (figure?.notes) {
                const { rows, since, left, right, y } = figure.notes, px = body * 0.9, wide = px * 4.2, count = still ? 5 : Math.min(5, Math.floor((now - since) / 60));
                rows.slice(0, count).forEach(([a, b], i) => {
                    const line = Math.min(Math.max(y, roof), ground - px * 7) + px * 1.2 * (i + 1);
                    write(a, px, Math.max(pad, left - wide - px), line, { bold: true });
                    write(b, px, Math.min(w - pad - wide, right + px), line + px * 1.8, { bold: true });
                });
            }

            // Objetivos: humanos primero, con su rumbo respecto al centro de la imagen
            const bearing = (p) => {
                const turn = Math.round((p.x / w - 0.5) * 60);
                return `${turn < 0 ? '-' : turn ? '+' : ''}${String(Math.abs(turn)).padStart(2, '0')}°`;
            };
            const spot = (box) => at({ x: box.x + box.w / 2, y: box.y + box.h / 2 }), goals = seen.faces.map((face) => ({ name: x.human, ...spot(face.box), human: true }));
            if (!goals.length && figure) goals.push({ name: x.human, x: figure.crown.x, y: figure.crown.y + body * 3, human: true });
            for (const [id, t] of tracks) if (t.named && t.label !== 'person') goals.push({ id, name: nameOf(t.label, language), ...spot(t.box) });
            const targets = goals.map((goal) => ({ ...goal, bearing: bearing(goal) }));

            // Mira redonda que pasa de un objeto a otro. Los humanos ya tienen su encuadre
            const marks = targets.filter((goal) => !goal.human);
            if (marks.length) {
                if (!marks.some(({ id }) => id === aim.id) || now - aim.since > 2200) {
                    const [first] = marks, next = marks[(marks.findIndex(({ id }) => id === aim.id) + 1) % marks.length] ?? first;
                    if (aim.id === null) Object.assign(aim, { x: next.x, y: next.y });
                    Object.assign(aim, { id: next.id, since: now });
                }
                const goal = marks.find(({ id }) => id === aim.id), r = 22 * k, pull = still ? 1 : 0.16;
                aim.x += (goal.x - aim.x) * pull;
                aim.y += (goal.y - aim.y) * pull;
                g.fillStyle = 'rgb(255 226 218 / 0.22)';
                g.strokeStyle = 'rgb(255 233 228 / 0.85)';
                g.lineWidth = 1.3 * k;
                g.beginPath();
                g.arc(aim.x, aim.y, r, 0, Math.PI * 2);
                g.fill();
                g.moveTo(aim.x + r * 0.5, aim.y);
                g.arc(aim.x, aim.y, r * 0.5, 0, Math.PI * 2);
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    g.moveTo(aim.x + dx * r * 0.3, aim.y + dy * r * 0.3);
                    g.lineTo(aim.x + dx * r * 1.25, aim.y + dy * r * 1.25);
                }
                g.stroke();
            } else aim.id = null;

            // Columna izquierda: estado, sumas de control y registro que se teclea
            const top = pad + body, line = body * 1.36, max = small ? 3 : 8;
            write(target || figure ? x.locked : x.mode, body * 1.15, pad, top, { bold: true, back: BACK });
            write(`${x.checksum} ${sum}`, body * 0.88, pad, top + body * 1.5, { color: DIM, back: BACK });
            if (!small) write(`${x.sectors} ${sums.join(' ')}`, body * 0.88, pad, top + body * 2.9, { color: DIM, back: BACK });
            const log = (logs[max] ??= createLog(max)), full = Boolean(figure) && !figure.pending && figure.measured.length > 0;
            if (full && !whole) log.push(journal.done(figure.measured.reduce((sum, zone) => sum + figure.cover[zone], 0) / figure.measured.length));
            whole = full;
            const { rows: typed, begun, typing } = live ? log.step(now, () => journal.next({ ...lens, sums, now, targets, points: target?.points.length ?? 0, measured: figure?.measured.length ?? 0, anger: threat.anger }), still) : { rows: [], begun: 0 };
            const start = top + body * (small ? 3.1 : 4.7), end = typed.findLastIndex((row) => row.length > 0);
            typed.forEach((row, i) => {
                if (!row) return;
                write(row, body * 0.88, pad, start + line * i, { bold: true, back: BACK });
                if (!typing || i !== end || still) return;
                g.fillStyle = INK; // cursor
                g.fillRect(pad + g.measureText(row).width + body * 0.3, start + line * i - body * 0.72, body * 0.5, body * 0.8);
            });
            if (figure?.measured.length && !small) {
                const from = start + line * max + body * 0.8;
                write(`${x.criteria}:`, body * 0.95, pad, from, { bold: true, back: BACK });
                figure.measured.forEach((zone, i) => {
                    const y0 = from + body * 1.45 * (i + 1);
                    write(x.zones[zone].toUpperCase(), body * 0.95, pad, y0, { back: BACK });
                    write(`${Math.round(figure.cover[zone] * 100)}%`, body * 0.95, pad + body * 8.6, y0, { align: 'right', back: BACK });
                });
            }

            // Columna derecha: lecturas, objetivos, plano de situación y código
            const face = target ? (x.faces[target.sign] ?? x.neutral) : '-';
            [[x.threat, `${Math.round(threat.anger)}%`], [x.insults, threat.insults], [x.objects, [...tracks.values()].filter((t) => t.named).length], [x.face, face]].forEach(([name, value], i) =>
                write(`${name}: ${value}`, body, w - pad, top + body * i * 1.5, { align: 'right', back: BACK })
            );
            if (!small && live) {
                let y0 = top + body * 7;
                write(`${x.targets}: ${String(targets.length).padStart(2, '0')}`, body * 0.95, w - pad, y0, { align: 'right', bold: true, back: BACK });
                targets.slice(0, 4).forEach((goal, i) => write(`${String(i + 1).padStart(2, '0')} ${goal.name.toUpperCase()} ${goal.bearing}`, body * 0.88, w - pad, (y0 += line), { align: 'right', color: goal.human ? INK : DIM, back: BACK }));
                const gw = body * 9, gh = body * 5.4, gx = w - pad - gw, gy = y0 + body * 1.1;
                g.strokeStyle = 'rgb(255 214 204 / 0.45)';
                g.lineWidth = k;
                g.beginPath();
                for (let i = 0; i <= 10; i++) {
                    g.moveTo(gx + (gw * i) / 10, gy);
                    g.lineTo(gx + (gw * i) / 10, gy + gh);
                }
                for (let i = 0; i <= 6; i++) {
                    g.moveTo(gx, gy + (gh * i) / 6);
                    g.lineTo(gx + gw, gy + (gh * i) / 6);
                }
                g.stroke();
                for (const goal of targets) {
                    const r = (goal.human ? 3.4 : 2.4) * k;
                    g.fillStyle = goal.human ? INK : HOT;
                    g.fillRect(gx + gw * Math.min(1, Math.max(0, goal.x / w)) - r, gy + gh * Math.min(1, Math.max(0, goal.y / h)) - r, r * 2, r * 2);
                }
                // Código que corre, como en la película
                if (now - fed > (still ? 1e9 : 130) || !feed.length) {
                    fed = now;
                    const n = Math.floor(now * 31);
                    feed = [...feed, `${hex(0x9000 + (n % 4096), 4)}  ${OPS[n % OPS.length]} $${hex(n * 2654435761, 4)}`].slice(-7);
                }
                feed.forEach((row, i) => write(row, body * 0.82, w - pad, gy + gh + body * (1.6 + i * 1.3), { align: 'right', color: DIM }));
            }

            // Veredicto y frase de Skynet
            const base = h - floor - 14 * k, bar = Math.min(w - pad * 2, 520 * k), left = (w - bar) / 2;
            g.fillStyle = 'rgb(18 0 0 / 0.7)';
            g.fillRect(left, base, bar, 7 * k);
            g.fillStyle = hot ? INK : HOT;
            g.fillRect(left, base, (bar * threat.anger) / 100, 7 * k);
            g.textBaseline = 'alphabetic';
            write(x.level[level].toUpperCase(), (small ? 21 : 28) * k, w / 2, base - 13 * k, { align: 'center', bold: true, back: hot ? 'rgb(150 8 0 / 0.85)' : BACK });
            if (notice) {
                const px = (small ? 15 : 18) * k;
                font(px, true);
                const rows = fit(notice.text, Math.min(w - pad * 2.5, 640 * k)), shown = still ? 1e4 : (now - notice.at) / 16;
                let left = shown;
                rows.forEach((row, i) => {
                    if (left > 0) write(row.slice(0, left), px, w / 2, base - (small ? 58 : 72) * k - (rows.length - 1 - i) * px * 1.42, { align: 'center', bold: true, back: BACK });
                    left -= row.length;
                });
                // Menú de respuestas de la primera película, tras un insulto
                if (notice.menu && now - notice.at < 4200) {
                    const pick = Math.min(notice.pick, still ? notice.pick : Math.floor((now - notice.at) / 330));
                    const mx = small ? pad : pad, my = h * (small ? 0.34 : 0.56);
                    write(`${x.reply}:`, body * 1.05, mx, my, { bold: true, back: BACK });
                    x.replies.forEach((row, i) => write(row, body * 1.05, mx, my + body * 1.55 * (i + 1), i === pick ? { color: '#2a0200', bold: true, back: '#ffb3a6' } : { back: BACK }));
                }
            }
            return { named, began: figure?.began ?? null, blinking: figure?.blinking ?? false, pending: figure?.pending ?? false, begun };
        }
    };
}
