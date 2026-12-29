// Cuándo fiarse de lo que ven los detectores. Sin navegador, con pruebas.

export const SURE = 0.5; // para dar por visto un objeto nuevo
export const KEEP = 0.35; // para seguir viéndolo
export const HUMAN = 0.42; // para dar por vista a una persona sin más pruebas

// ¿Se rotula ya? Un humano tiene que verse claro y dos veces; una cosa, clara. Solo a las máquinas les basta con
// salir dudosas en cuatro análisis: con lo demás, una pared acaba siendo una tabla de surf
export const believe = (label, score, times, machine = false) => (label === 'person' ? score >= SURE && times >= 2 : score >= SURE || (machine && times >= 4));

const HOLD = 4000; // ms que dura la confianza en un cuerpo desde la última prueba
const TWICE = 2500; // ms entre dos avistamientos dudosos para que sumen

const inside = (p, b, pad) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;
const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// Recuadro de los puntos de postura que se ven
export function boxOf(points) {
    const good = points.filter((p) => (p.visibility ?? 1) > 0.5);
    if (good.length < 3) return null;
    const xs = good.map((p) => p.x), ys = good.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// El detector de postura inventa cuerpos donde no hay nadie (unos fogones, un abrigo). Solo vale el cuerpo que
// confirma otro detector en el mismo sitio: una cara, una persona clara o una dudosa vista dos veces.
export function createTrust() {
    let until = -Infinity, doubt = -Infinity, checked = null;
    // `things` es la lista del último análisis de objetos: la misma lista no cuenta dos veces
    return (points, { faces, things }, now) => {
        const body = points && boxOf(points);
        if (!body) return false;
        const area = Math.max(body.w * body.h, 1e-6);
        const face = faces.some(({ box }) => inside({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, body, Math.max(box.w, box.h)));
        const person = things.filter((t) => t.label === 'person' && shared(t.box, body) > area * 0.35).reduce((best, t) => Math.max(best, t.score), 0);
        if (face || person >= SURE) until = now + HOLD;
        else if (person > 0 && things !== checked) {
            if (now - doubt < TWICE || now < until) until = now + HOLD;
            doubt = now;
        }
        checked = things;
        return now < until;
    };
}

// Niveles de la imagen: qué brillo pasa a negro y cuál a blanco. Aclara cocinas oscuras sin quemar las claras.
// Recibe los píxeles RGBA de una miniatura
export function levelsOf(data) {
    const light = [];
    for (let i = 0; i < data.length; i += 4) light.push((data[i] * 0.3 + data[i + 1] * 0.55 + data[i + 2] * 0.15) / 255);
    light.sort((a, b) => a - b);
    const at = (part) => light[Math.floor((light.length - 1) * part)];
    const low = Math.min(at(0.03) * 0.8, 0.2);
    return { low, high: Math.max(at(0.97), low + 0.35) }; // con poca luz no se fuerza más: solo sacaría ruido
}
