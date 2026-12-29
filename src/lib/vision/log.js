// Registro que se teclea letra a letra, en bloques cortos con pausas. Sin navegador, con pruebas.
const SPEED = 26, PAUSE = 1700; // ms por letra y entre bloques

export function createLog(max) {
    let rows = [], queue = [], from = 0, rest = 0, typing = false;
    const long = (list) => list.reduce((n, row) => n + row.length, 0);
    let fresh = 0; // cuántas filas del final son del bloque en curso
    return {
        // Un aviso importante pasa delante de lo que toque
        push: (block) => queue.push(block),
        // `next` da el siguiente bloque. `begun`: ms que durará el tecleo, solo en el fotograma en que empieza
        step(now, next, still) {
            let begun = 0;
            if (typing && now - from >= long(rows.slice(-fresh)) * SPEED) {
                typing = false;
                rest = now + PAUSE;
            }
            if (!typing && now >= (queue.length ? rest - PAUSE * 0.8 : rest)) {
                const block = (queue.shift() ?? next()).slice(0, max);
                rows = [...rows, ...block].slice(-max);
                [fresh, from, typing, begun] = [block.length, now, true, long(block) * SPEED];
            }
            let left = !typing || still ? Infinity : Math.floor((now - from) / SPEED);
            const shown = rows.map((row, i) => {
                if (i < rows.length - fresh) return row;
                const part = row.slice(0, Math.max(0, left));
                left -= row.length;
                return part;
            });
            return { rows: shown, begun, typing };
        }
    };
}
