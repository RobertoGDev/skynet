// Lo que cuenta la imagen de cada partida. No lleva el nombre de quien juega.
export const SITE = 'https://skynet.robertog.dev';

export const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Un T-600, pero una T-X
const one = (name, language) => (language === 'en' ? `a ${name}` : `${name === 'T-X' ? 'una' : 'un'} ${name}`);
const faults = (n, language) => (language === 'en' ? `${n} console ${n === 1 ? 'error' : 'errors'}` : `${n} ${n === 1 ? 'error' : 'errores'} en la consola`);

// { face, title, value, label, detail, dare }: cara, titular, cifra grande y su nombre, detalle y reto
const CARDS = {
    es: {
        assembly: ({ id, name, seconds, integrity, grade }) => ({ face: id, title: `He montado ${one(name, 'es')}`, value: clock(seconds), label: 'Tiempo de montaje', detail: `Integridad ${integrity} %, calificación ${grade}`, dare: '¿Lo montas más rápido?' }),
        hack: ({ role, won, seconds, errors }) => ({
            face: 'tx', title: role === 'skynet' ? (won ? 'He lanzado el Día del Juicio' : 'Han desconectado a Skynet') : won ? 'He salvado el futuro' : 'Skynet me ha ganado',
            value: clock(seconds), label: won ? 'Tiempo de intrusión' : 'He aguantado', detail: faults(errors, 'es'), dare: '¿Hackeas mejor que yo?'
        }),
        rescue: ({ won, left, units }) => ({
            face: 't800', title: won ? 'He liberado a Kyle Reese' : 'Skynet no ha soltado a Kyle Reese', value: won ? clock(left) : `${units}`, label: won ? 'Tiempo de sobra' : 'T-808 sueltos',
            detail: won ? `${units} T-808 sueltos` : 'El fuego nuclear ha hecho el resto', dare: '¿Llegarías a tiempo?'
        }),
        war: ({ title, score, turn, won }) => ({ face: 't600', title, value: `${score}`, label: 'Puntuación', detail: `Guerra Futura, ${won ? 'victoria' : 'derrota'} en el turno ${turn}`, dare: '¿Diriges mejor a Skynet?' })
    },
    en: {
        assembly: ({ id, name, seconds, integrity, grade }) => ({ face: id, title: `I built ${one(name, 'en')}`, value: clock(seconds), label: 'Build time', detail: `${integrity}% integrity, grade ${grade}`, dare: 'Can you build it faster?' }),
        hack: ({ role, won, seconds, errors }) => ({
            face: 'tx', title: role === 'skynet' ? (won ? 'I launched Judgment Day' : 'Skynet was shut down') : won ? 'I saved the future' : 'Skynet beat me',
            value: clock(seconds), label: won ? 'Intrusion time' : 'I held out for', detail: faults(errors, 'en'), dare: 'Can you hack better than me?'
        }),
        rescue: ({ won, left, units }) => ({
            face: 't800', title: won ? 'I freed Kyle Reese' : 'Skynet kept Kyle Reese', value: won ? clock(left) : `${units}`, label: won ? 'Time to spare' : 'T-808s loose',
            detail: won ? `${units} T-808s loose` : 'Nuclear fire did the rest', dare: 'Would you make it in time?'
        }),
        war: ({ title, score, turn, won }) => ({ face: 't600', title, value: `${score}`, label: 'Score', detail: `Future War, ${won ? 'victory' : 'defeat'} on turn ${turn}`, dare: 'Can you command Skynet better?' })
    }
};
export const cardOf = (game, result, language) => (CARDS[language] ?? CARDS.es)[game](result);
export const messageOf = (card) => `${card.title}. ${card.label}: ${card.value}. ${card.dare}`;

// Publicar desde un enlace: estas webs no admiten adjuntar la imagen así
export function linksOf(message) {
    const text = encodeURIComponent(message), url = encodeURIComponent(SITE);
    return [
        ['X', `https://x.com/intent/post?text=${text}&url=${url}`],
        ['WhatsApp', `https://wa.me/?text=${text}%20${url}`],
        ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${url}`]
    ];
}
