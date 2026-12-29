// Malla del cuerpo: cuadrícula fina, sin diagonales, como cuando el T-800 mide al motorista en Terminator 2
import { PARTS, STAGES, ZONES, coverOf, createMemory, createReveal, createSettle } from '../../lib/vision/body.js';

const MANY = 3, LINGER = 900; // filas para dar por vista una parte, y ms que quedan las medidas de la última
const three = (n) => String(Math.round(Math.min(0.999, Math.max(0, n)) * 1000)).padStart(3, '0');

export function createGrid(g) {
    const remember = createMemory(), settle = createSettle(), reveal = createReveal();
    let before = 0, tally = null;
    return {
        // Devuelve lo que se ve de cada zona, las ya medidas, el punto más alto del cuerpo y las medidas que se teclean
        draw({ body, person, anchor, now, at, k, still }) {
            const mesh = remember(body, now, Math.min(200, now - before), { person, anchor }), settled = settle(body, now);
            before = now;
            const present = (id) => mesh[id]?.rows.filter((row) => row.on).length >= MANY;
            const visible = Object.keys(STAGES).filter((stage) => STAGES[stage].some(present));
            const { stage, lit, began, done, pending } = reveal(visible, (one) => STAGES[one].every((id) => !present(id) || settled(id)), now);
            const edges = (ids) => ids.flatMap((id) => mesh[id]?.rows.filter((row) => row.on) ?? []).flatMap((row) => [at(row.a), at(row.b)]);
            const all = edges(Object.keys(mesh));
            if (!all.length) return null;
            const crown = all.reduce((m, p) => (p.y < m.y ? p : m));

            if (began) {
                // Medidas reales de la parte: posición de sus bordes en milésimas de la imagen
                const rows = STAGES[began].filter(present).flatMap((id) => mesh[id].rows.filter((row) => row.on));
                const some = Array.from({ length: 5 }, (_, i) => rows[Math.floor((i * (rows.length - 1)) / 4)]);
                tally = { stage: began, since: now, rows: some.map(({ a, b }) => [three(a.x) + three(a.y), three(b.x) + three(b.y)]) };
            }
            if (tally && !stage && (now - tally.since > LINGER || !visible.includes(tally.stage))) tally = null;
            let notes = null;
            if (tally) {
                const spots = edges(STAGES[tally.stage]), xs = spots.map((p) => p.x), ys = spots.map((p) => p.y);
                if (spots.length) notes = { ...tally, left: Math.min(...xs), right: Math.max(...xs), y: Math.min(...ys) };
            }

            if (stage && (lit || still)) {
                const lines = new Path2D(), rim = new Path2D();
                for (const id of STAGES[stage].filter(present)) {
                    const { cols } = PARTS[id];
                    // Cada fila se comba y las columnas se aprietan en los bordes: da volumen de cilindro
                    const net = mesh[id].rows.map(({ a, b, on }) => {
                        if (!on) return null;
                        const p = at(a), q = at(b), dx = q.x - p.x, dy = q.y - p.y;
                        return Array.from({ length: cols + 1 }, (_, j) => {
                            const t = 0.5 - 0.5 * Math.cos((Math.PI * j) / cols), up = 4 * t * (1 - t) * 0.11;
                            return { x: p.x + dx * t - dy * up, y: p.y + dy * t + dx * up };
                        });
                    });
                    const line = (path, p, q) => {
                        path.moveTo(p.x, p.y);
                        path.lineTo(q.x, q.y);
                    };
                    net.forEach((row, i) => {
                        if (!row) return;
                        const next = net[i + 1], border = !net[i - 1] || !next;
                        for (let j = 0; j < cols; j++) line(border ? rim : lines, row[j], row[j + 1]);
                        if (next) for (let j = 0; j <= cols; j++) line(j === 0 || j === cols ? rim : lines, row[j], next[j]);
                    });
                }
                g.lineJoin = g.lineCap = 'round';
                g.strokeStyle = '#fff4ea';
                g.lineWidth = 1.3 * k;
                g.stroke(lines);
                g.lineWidth = 2.2 * k;
                g.stroke(rim);
                g.lineCap = 'butt';
            }
            const measured = ZONES.filter((zone) => {
                const own = visible.filter((one) => PARTS[STAGES[one][0]].zone === zone);
                return own.length > 0 && own.every((one) => done.has(one));
            });
            return { cover: coverOf(mesh), measured, crown, notes, began, blinking: stage !== null, pending };
        }
    };
}
