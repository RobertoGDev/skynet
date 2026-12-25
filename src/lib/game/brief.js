// Resumen de la partida para el prompt de Skynet. Parte de la vista del jugador,
// así que Skynet tampoco sabe en el chat lo que no se ha explorado.
const NAMES = {
  sf: 'San Francisco (Skynet Central)', la: 'Los Ángeles', colorado: 'Montaña Cheyenne', mexico: 'Ciudad de México',
  nyc: 'Nueva York', london: 'Londres', madrid: 'Madrid', berlin: 'Berlín', moscow: 'Moscú', tokyo: 'Tokio',
};
const ENDINGS = {
  connor: 'victoria: John Connor eliminado',
  extermination: 'victoria: todos los sectores bajo control',
  paradox: 'victoria: 1984 alterado y Connor nunca nació',
  core: 'derrota: la resistencia tomó Skynet Central',
  grid: 'derrota: la resistencia destruyó la red de defensa en 2029',
};
const EVENTS = {
  attack_won: (e) => `las máquinas tomaron ${NAMES[e.to]}`,
  attack_lost: (e) => `fracasó el asalto a ${NAMES[e.to]}`,
  raid_held: (e) => `se rechazó un ataque humano a ${NAMES[e.to]}`,
  raid_lost: (e) => `la resistencia tomó ${NAMES[e.to]}`,
  scan_connor: (e) => `se localizó a Connor en ${NAMES[e.to]}`,
  connor_fled: (e) => `Connor escapó de ${NAMES[e.to]}`,
  t1000_miss: (e) => `el T-1000 falló al intentar eliminar a Connor en ${NAMES[e.to]}`,
  t1000_sabotage: (e) => `un T-1000 saboteó ${NAMES[e.to]}`,
  temporal_failed: () => 'falló el desplazamiento temporal a 1984',
};

export function describeGame(view, record) {
  const lines = [];
  if (view) {
    const mine = view.sectors.filter((s) => s.owner === 'skynet');
    const theirs = view.sectors.filter((s) => s.owner === 'resistance');
    const connor = theirs.find((s) => s.connor);
    lines.push(
      view.outcome
        ? `La campaña terminó en el turno ${view.turn}. Resultado: ${ENDINGS[view.outcome]}.`
        : `Campaña en curso, turno ${view.turn} de ${view.maxTurns}. Energía ${view.energy}.`,
      `Sectores tuyos: ${mine.map((s) => `${NAMES[s.id]} (${s.t800} T-800, ${s.hk} HK)`).join('; ') || 'ninguno'}.`,
      `Sectores humanos: ${theirs.map((s) => `${NAMES[s.id]} (${s.force === null ? 'sin explorar' : `fuerza ${s.force}`})`).join('; ') || 'ninguno'}.`,
      connor ? `Connor está localizado en ${NAMES[connor.id]}.` : 'Se desconoce la posición de Connor.'
    );
    const recent = view.log.filter((e) => EVENTS[e.key]).slice(-6).map((e) => `turno ${e.turn}: ${EVENTS[e.key](e)}`);
    if (recent.length) lines.push(`Últimos hechos: ${recent.join('; ')}.`);
  }
  if (record?.played) {
    lines.push(`Campañas anteriores del operador: ${record.played}, ganadas ${record.wins}. Última: ${ENDINGS[record.last]}.`);
  }
  if (!lines.length) return '';
  return `ESTADO REAL DE LA GUERRA\nEl usuario es el operador que da órdenes a tus fuerzas. Estos son los únicos datos ciertos de su campaña; no inventes otros sobre ella y menciónalos solo si vienen a cuento.\n${lines.join('\n')}`;
}
