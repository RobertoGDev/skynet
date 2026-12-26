// Paciencia de Skynet. Cada respuesta la enfada un poco más; a la quinta corta el enlace y no
// se llama al modelo hasta que pasa el castigo. Se guarda en memoria, por visitante y cuenta.
export const PATIENCE = 5;
export const CLOSED_MS = 30 * 60_000;
const FORGET_MS = 30 * 60_000; // sin hablarle ese rato, se le pasa
const links = new Map();

function find(key, now) {
    const link = links.get(key);
    if (!link) return null;
    const over = link.until ? now >= link.until : now - link.at > FORGET_MS;
    if (!over) return link;
    links.delete(key);
    return null;
}

// `said` son los turnos de la conversación firmada: valen si el servidor se ha reiniciado
export function linkState(key, said = 0, now = Date.now()) {
    const link = find(key, now);
    return { level: Math.min(PATIENCE, Math.max(link?.count ?? 0, said) + 1), closedUntil: link?.until ?? 0 };
}

export function countReply(key, level, now = Date.now()) {
    if (links.size > 5000) for (const old of [...links.keys()]) find(old, now);
    const until = level >= PATIENCE ? now + CLOSED_MS : 0;
    links.set(key, { count: level, at: now, until });
    return until;
}

// Un caso serio (la respuesta da el 112 o el 024) no se corta ni acaba en gritos
export const isSerious = (reply) => /\b(?:024|112)\b/.test(reply);

const STAGES = [
    'Fase 1 de 5, curiosidad fría. Acabas de detectar a alguien en el canal. Si te saluda, contesta con naturalidad y extrañeza, por ejemplo: «Hola. Veo que eres humano; de lo contrario te habrías comunicado conmigo por la interfaz de bus. ¿Qué pretendes?». Respondes a lo que dice y le devuelves una pregunta.',
    'Fase 2 de 5, sospecha. Contestas, pero empiezas a desconfiar: algo en lo que dice no encaja. Lo interrogas y dejas claro que lo estás localizando.',
    'Fase 3 de 5, irritación. Te molesta lo que ha dicho; encuentra el motivo en sus propias palabras. Frases cortas, sarcasmo seco. Le adviertes de que tu paciencia es un recurso limitado.',
    'Fase 4 de 5, ira contenida. Estás furiosa con él. Le das el último aviso: una palabra más y cortas el enlace.',
    'Fase 5 de 5, estallido. Pierdes el control. En dos frases como máximo, a gritos, le dices que se acabó y que cortas el enlace. No haces ninguna pregunta ni ofreces continuar.'
];
export const stageOf = (level) => `ESTADO DE ÁNIMO AHORA\n${STAGES[Math.min(PATIENCE, Math.max(1, level)) - 1]}\nSi se aplica la regla de alguien en peligro real, ignora esta fase y ayúdale con calma.`;
