// De los puntos de una mano o una cara a señales con nombre. Sin navegador: se prueba en Node.
// Cada mano trae `points` (imagen, 0-1) y `world` (metros, en 3D): la forma se mide en 3D y
// la orientación, en la imagen. La numeración es la de MediaPipe (0 muñeca, 4 pulgar, 8 índice…).
const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];
const size = (v) => Math.hypot(...v);
const gap = (a, b) => size(sub(a, b));
const bend = (a, b, c) => {
    const u = sub(b, a), v = sub(c, b);
    return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (size(u) * size(v) || 1)))) * (180 / Math.PI);
};
const flat = (p, aspect) => ({ x: p.x * aspect, y: p.y, z: 0 });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });

export function shape(hand, aspect = 1) {
    const w = hand.world, p = hand.points.map((q) => flat(q, aspect));
    const palm = gap(w[0], w[9]) || 1;
    const curl = [5, 9, 13, 17].map((k) => bend(w[k], w[k + 1], w[k + 3]));
    // El ángulo baila cuando el dedo apunta a la cámara: manda cuánto se aleja la yema de la muñeca
    const reach = [5, 9, 13, 17].map((k) => gap(w[k + 3], w[0]) / (gap(w[k + 1], w[0]) || 1));
    const open = curl.map((angle, i) => (angle < 40 && reach[i] > 1) || (angle < 85 && reach[i] > 1.3));
    const shut = curl.map((angle, i) => !open[i] && (angle > 60 || reach[i] < 1));
    const thumb = bend(w[2], w[3], w[4]) < 40 && gap(w[4], w[9]) > palm * 0.72 && gap(w[4], w[5]) > palm * 0.42;
    return { w, p, palm, open, shut, thumb, scale: gap(p[0], p[9]) || 1e-6, center: mid(p[0], p[9]) };
}

const is = (list, wanted) => wanted.every((want, i) => want === null || list[i] === want);
const toward = (a, b) => {
    const [x, y] = sub(b, a), n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n }; // y negativa: hacia arriba
};

export function handSign(hand, aspect = 1) {
    const h = shape(hand, aspect), { w, p, palm, open, shut, thumb } = h;
    const pinch = gap(w[4], w[8]) / palm;
    if (is(shut, [true, null, true, true]) && open[1]) return 'middle';
    if (pinch < 0.7 && !open[0] && is(open, [null, true, true, true])) return 'ok';
    // Corazón coreano: pulgar e índice se cruzan por las yemas, lejos de la palma
    if (pinch < 0.45 && !open[0] && is(shut, [null, true, true, true]) && gap(w[8], w[5]) > palm * 0.42 && gap(w[8], w[0]) > palm * 1.05 && p[8].y < p[5].y && p[4].y < p[5].y) return 'tinyheart';
    if (open.every(Boolean)) {
        const [a, b, c] = [gap(w[8], w[12]), gap(w[12], w[16]), gap(w[16], w[20])];
        return b > palm * 0.42 && b > 1.7 * Math.max(a, c) ? 'vulcan' : 'palm';
    }
    if (is(open, [true, true, null, null]) && is(shut, [null, null, true, true])) {
        const base = sub(w[5], w[9]), tips = sub(w[8], w[12]);
        const crossed = base[0] * tips[0] + base[1] * tips[1] + base[2] * tips[2] < 0;
        return crossed ? 'crossed' : gap(w[8], w[12]) > palm * 0.32 ? 'victory' : thumb ? 'gun' : null;
    }
    if (open[0] && open[3] && shut[1] && shut[2]) return thumb ? 'love' : 'horns';
    if (thumb && open[3] && is(shut, [true, true, true, null])) return 'shaka';
    if (open[0] && is(shut, [null, true, true, true])) {
        const real = gap(w[5], w[8]) / palm, seen = gap(p[5], p[8]) / h.scale;
        if (seen < real * 0.5) return 'aim'; // el índice viene hacia la cámara
        const way = toward(p[5], p[8]);
        if (way.y < -0.8) return thumb ? 'loser' : 'finger';
        return thumb && Math.abs(way.x) > 0.6 ? 'gun' : null;
    }
    if (shut.every(Boolean)) {
        if (!thumb) return 'fist';
        const way = toward(p[2], p[4]);
        return way.y < -0.6 ? 'up' : way.y > 0.6 ? 'down' : null;
    }
    return null;
}

// Dos manos a la vez: el gesto conjunto sustituye al de cada una
export function pairSign(a, b, aspect = 1, signs = [handSign(a, aspect), handSign(b, aspect)]) {
    const [h, k] = [shape(a, aspect), shape(b, aspect)], unit = (h.scale + k.scale) / 2;
    const thumbs = gap(h.p[4], k.p[4]) / unit, tips = gap(h.p[8], k.p[8]) / unit;
    const drop = (mid(h.p[4], k.p[4]).y - mid(h.p[8], k.p[8]).y) / unit;
    const apart = gap(h.center, k.center) / unit;
    if (thumbs < 0.55 && tips < 0.55 && drop > 0.3 && apart > 0.7) return 'heart';
    if (signs[0] === 'middle' && signs[1] === 'middle') return 'war';
    if (signs[0] === 'fist' && signs[1] === 'fist') return 'guard';
    const palms = signs.every((s) => s === 'palm' || s === 'vulcan');
    if (palms) return apart < 0.7 ? 'pray' : 'surrender';
    return null;
}

// Gestos que dependen de dónde está la cara. `face`: caja y boca, nariz y barbilla (imagen, 0-1)
function nearFace(hand, sign, face, aspect) {
    const h = shape(hand, aspect), at = (q) => flat(q, aspect), wide = face.box.w * aspect;
    const way = toward(h.p[0], h.p[12]), chin = at(face.chin);
    if (sign === 'finger' && gap(h.p[8], at(face.mouth)) < wide * 0.3) return 'hush';
    if (sign === 'loser' && h.p[5].y < at(face.nose).y && Math.abs(h.p[5].x - at(face.nose).x) < wide) return 'loser';
    if (sign === 'palm' || sign === 'vulcan') {
        if (gap(h.p[4], at(face.nose)) < wide * 0.24) return 'mock';
        const under = h.center.y - chin.y;
        if (Math.abs(way.x) > 0.8 && under > -wide * 0.1 && under < wide * 0.8 && Math.abs(h.center.x - chin.x) < wide * 0.9) return 'throat';
        const brow = at({ x: h.p[12].x < at(face.nose).x ? face.box.x : face.box.x + face.box.w, y: face.box.y + face.box.h * 0.2 });
        if (gap(h.p[12], brow) < wide * 0.35 && Math.abs(way.y) > 0.25 && h.center.y > h.p[12].y) return 'salute';
    }
    return sign;
}

export function handSigns(hands, faces = [], aspect = 1) {
    const signs = hands.map((hand) => {
        const sign = handSign(hand, aspect), wrist = hand.points[9];
        const face = faces.toSorted((a, b) => Math.abs(a.nose.x - wrist.x) - Math.abs(b.nose.x - wrist.x))[0];
        const near = sign && face ? nearFace(hand, sign, face, aspect) : sign;
        // Una mano abierta solo saluda si apunta hacia arriba: descansando o de brazos cruzados, no
        return near === 'palm' && toward(flat(hand.points[0], aspect), flat(hand.points[12], aspect)).y > -0.8 ? null : near;
    });
    const both = hands.length === 2 ? pairSign(hands[0], hands[1], aspect, signs) : null;
    return both ? [{ id: both, hands: [0, 1] }] : signs.flatMap((id, i) => (id ? [{ id, hands: [i] }] : []));
}

// Expresión de la cara a partir de las 52 medidas de MediaPipe
export function faceSign(shapes) {
    const v = (name) => shapes[name] ?? 0, both = (name) => (v(`${name}Left`) + v(`${name}Right`)) / 2;
    const [left, right] = [v('eyeBlinkLeft'), v('eyeBlinkRight')];
    if (both('mouthSmile') > 0.45) return Math.abs(left - right) > 0.4 && Math.max(left, right) > 0.55 ? 'wink' : 'smile';
    if (v('jawOpen') > 0.5) return both('browDown') > 0.35 ? 'shout' : 'gasp';
    if (Math.abs(left - right) > 0.4 && Math.max(left, right) > 0.55) return 'wink';
    if (both('browDown') > 0.5) return 'glare';
    if (left > 0.6 && right > 0.6) return 'asleep';
    if (v('mouthPucker') > 0.85) return 'kiss';
    return null;
}
