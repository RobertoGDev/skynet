// Lo que Skynet teclea en su registro. Son lecturas reales de la cámara y del análisis, no números inventados
const pad = (n, size) => String(Math.max(0, Math.round(n))).padStart(size, '0');
const WORDS = {
    es: { grid: 'Precisión de rejilla', mode: 'Modo', levels: 'Niveles de imagen', check: 'Suma verificada', sector: 'Sector', chrono: 'Cronómetro interno', cycles: 'Ciclos por segundo', memory: 'Búfer de imagen', frame: 'Cuadro', sweep: 'Barrido del entorno', none: 'Sin objetivos', track: 'Seguimiento activo', targets: 'Objetivos', face: 'Análisis facial', points: 'Puntos', figure: 'Medición de figura', zones: 'Zonas', threat: 'Evaluación de amenaza', level: 'Nivel', bearing: 'Rumbo', ident: 'Identidad', unknown: 'Sin registro', done: 'Medición completa', fit: 'Coincidencia' },
    en: { grid: 'Grid precision', mode: 'Mode', levels: 'Image levels', check: 'Checksum verified', sector: 'Sector', chrono: 'Internal chrono', cycles: 'Cycles per second', memory: 'Image buffer', frame: 'Frame', sweep: 'Environment sweep', none: 'No targets', track: 'Tracking active', targets: 'Targets', face: 'Face analysis', points: 'Points', figure: 'Figure measurement', zones: 'Zones', threat: 'Threat assessment', level: 'Level', bearing: 'Bearing', ident: 'Identity', unknown: 'Not on file', done: 'Assessment complete', fit: 'Match' }
};

export function createJournal(language) {
    const t = WORDS[language] ?? WORDS.es, up = (...rows) => rows.map((row) => row.toUpperCase());
    let turn = 0;
    return {
        done: (cover) => up(t.done, `${t.fit} ${pad(cover * 100, 2)}%`),
        next({ wide, high, low, top, sums, now, rate, frames, targets, points, measured, anger }) {
            const letter = turn % 4;
            const blocks = [
                () => up(t.grid, `${t.mode} ${wide}X${high}`),
                () => up(t.check, `${t.sector} ${'ABCD'[letter]} ${sums[letter] ?? ''}`),
                () => (targets.length ? up(t.track, `${t.targets} ${pad(targets.length, 2)}`) : up(t.sweep, t.none)),
                () => up(t.levels, `${pad(low * 255, 3)} / ${pad(top * 255, 3)}`),
                points ? () => up(t.face, `${t.points} ${points}`) : null,
                measured ? () => up(t.figure, `${t.zones} ${measured}/5`) : null,
                points ? () => up(t.ident, t.unknown) : null,
                () => up(t.threat, `${t.level} ${pad(anger, 3)}`),
                () => up(t.memory, `${t.frame} ${pad(frames, 6)}`),
                targets[0] ? () => up(targets[0].name, `${t.bearing} ${targets[0].bearing}`) : null,
                () => up(t.chrono, `${pad(now / 1000, 6)}.${pad((now % 1000) / 10 - 0.5, 2)}`),
                () => up(t.cycles, pad(rate, 3))
            ].filter(Boolean);
            return blocks[turn++ % blocks.length]();
        }
    };
}
