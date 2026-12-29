// Malla del cuerpo: triángulos finos y blancos, como el análisis de la sonrisa en Terminator 2
import { PARTS, ZONES, coverOf, createMemory } from '../../lib/vision/body.js';

const STEP = 260, TURN = 1800, GONE = 2500; // ms: entre zonas al aparecer, en cada una al repasarlas y sin nadie para volver a empezar

export function createGrid(g) {
    const remember = createMemory(), heat = {};
    let since = 0, last = -Infinity, before = 0, active = null, moved = 0;
    return {
        // Devuelve las zonas ya analizadas, con lo que se ve de cada una, y la que se está repasando
        draw({ body, person, anchor, now, at, k, still }) {
            const ms = Math.min(200, now - before), mesh = remember(body, now, ms, { person, anchor });
            before = now;
            if (!Object.keys(mesh).length) return null;
            // La aparición zona a zona solo ocurre con alguien nuevo, no tras un despiste
            if (now - last > GONE) since = now;
            last = now;
            const age = still ? 1e6 : now - since, cover = coverOf(mesh), shown = ZONES.filter((zone, i) => cover[zone] > 0 && age > i * STEP);
            // El repaso avanza a la siguiente zona visible, sin saltos aunque cambie la lista
            if (still) active = null;
            else if (shown.length && (!shown.includes(active) || now - moved > TURN)) {
                active = ZONES.map((_, i) => ZONES[(ZONES.indexOf(active) + 1 + i) % ZONES.length]).find((zone) => shown.includes(zone));
                moved = now;
            }
            for (const zone of ZONES) heat[zone] = (heat[zone] ?? 0) + ((zone === active ? 1 : 0) - (heat[zone] ?? 0)) * (1 - Math.exp(-ms / 180));
            let mark = null;
            g.lineJoin = 'round';
            for (const [id, { rows, alpha }] of Object.entries(mesh)) {
                const { zone, cols } = PARTS[id];
                if (!shown.includes(zone)) continue;
                const hot = heat[zone], grown = Math.min(1, (age - ZONES.indexOf(zone) * STEP) / 420);
                // Cada fila se comba y las columnas se aprietan en los bordes: da volumen de cilindro
                const net = rows.map(({ a, b, on }, i) => {
                    if (!on || i / rows.length > grown) return null;
                    const p = at(a), q = at(b), dx = q.x - p.x, dy = q.y - p.y, bow = 0.11;
                    return Array.from({ length: cols + 1 }, (_, j) => {
                        const t = 0.5 - 0.5 * Math.cos((Math.PI * j) / cols), up = 4 * t * (1 - t) * bow;
                        return { x: p.x + dx * t - dy * up, y: p.y + dy * t + dx * up };
                    });
                });
                const lines = new Path2D(), rim = new Path2D(), skin = new Path2D();
                const line = (path, p, q) => {
                    path.moveTo(p.x, p.y);
                    path.lineTo(q.x, q.y);
                };
                net.forEach((row, i) => {
                    if (!row) return;
                    for (let j = 0; j < cols; j++) line(lines, row[j], row[j + 1]);
                    const next = net[i + 1];
                    if (!next) return;
                    for (let j = 0; j <= cols; j++) {
                        line(j === 0 || j === cols ? rim : lines, row[j], next[j]);
                        if (j === cols) continue;
                        const lean = (i + j) % 2; // diagonales alternas: triángulos
                        line(lines, row[j + 1 - lean], next[j + lean]);
                    }
                    skin.moveTo(row[0].x, row[0].y);
                    [...row.slice(1), ...next.toReversed()].forEach((p) => skin.lineTo(p.x, p.y));
                    skin.closePath();
                });
                g.globalAlpha = alpha;
                g.fillStyle = `rgb(${20 + 235 * hot} ${214 * hot} ${204 * hot} / 0.18)`;
                g.fill(skin);
                g.strokeStyle = `rgb(255 235 229 / ${0.55 + 0.35 * hot})`;
                g.lineWidth = (0.9 + 0.25 * hot) * k;
                g.stroke(lines);
                g.lineWidth = 1.7 * k;
                g.stroke(rim);
                g.globalAlpha = 1;
                const row = net.find(Boolean);
                if (zone === active && row) {
                    const right = net.filter(Boolean).flatMap((r) => [r[0], r[cols]]).reduce((m, p) => (p.x > m.x ? p : m));
                    if (!mark || right.x > mark.x) mark = right;
                }
            }
            return { cover, shown, active, mark };
        }
    };
}
