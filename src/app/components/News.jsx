'use client';

import { useEffect, useRef, useState } from 'react';
import { tone } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import { Btn } from '../ui/Kit';
import s from './news.module.css';

// Al anunciar otra cosa basta con cambiar este valor: todos volverán a ver el aviso una vez
const CURRENT = 'vision-t800';
const KEY = 'skynet-news';
const TEXT = {
    es: {
        title: 'Skynet ya puede verte', text: 'Activa la cámara y mírate como te vería un T-\u2060800. Reconoce caras, objetos y gestos, y decide si eres amigo o enemigo.',
        hint: 'Un corazón con las manos la calma. Un mal gesto la enfurece.', privacy: 'La imagen se analiza en tu dispositivo: no se graba ni se envía a ningún sitio.',
        go: 'Probar la visión', later: 'Ahora no', signs: [['Signo de la paz', 'Pacífico'], ['Puño cerrado', 'Hostil']]
    },
    en: {
        title: 'Skynet can see you now', text: 'Turn on your camera and see yourself as a T-\u2060800 would. It recognises faces, objects and gestures, and decides whether you are friend or foe.',
        hint: 'A heart made with your hands calms it. A rude gesture enrages it.', privacy: 'The image is analysed on your device: it is not recorded or sent anywhere.',
        go: 'Try the vision', later: 'Not now', signs: [['Peace sign', 'Peaceful'], ['Closed fist', 'Hostile']]
    }
};

// Dos manos reales, en los 21 puntos que lee la visión: paz y puño
const HANDS = [
    [[0.49, 0.808], [0.573, 0.714], [0.593, 0.592], [0.498, 0.523], [0.403, 0.499], [0.529, 0.451], [0.543, 0.322], [0.546, 0.244], [0.549, 0.171], [0.442, 0.461], [0.416, 0.316], [0.401, 0.222], [0.382, 0.141], [0.373, 0.507], [0.341, 0.437], [0.394, 0.528], [0.429, 0.596], [0.314, 0.575], [0.292, 0.507], [0.336, 0.562], [0.373, 0.614]],
    [[0.436, 0.808], [0.57, 0.703], [0.674, 0.578], [0.649, 0.466], [0.524, 0.466], [0.57, 0.447], [0.591, 0.358], [0.584, 0.478], [0.569, 0.514], [0.474, 0.463], [0.491, 0.391], [0.51, 0.527], [0.504, 0.534], [0.389, 0.491], [0.409, 0.419], [0.437, 0.543], [0.427, 0.556], [0.307, 0.519], [0.345, 0.473], [0.371, 0.544], [0.353, 0.557]]
];
const FINGERS = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const PALM = [0, 1, 5, 9, 13, 17];
const HOLD = 2600, MOVE = 650;

function Hand({ signs }) {
    const canvas = useRef(null);
    const [bad, setBad] = useState(0);
    useEffect(() => {
        const node = canvas.current, g = node.getContext('2d');
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const from = performance.now();
        let raf = 0, shown = 0;
        const draw = (now) => {
            const w = node.clientWidth, h = node.clientHeight, k = Math.min(devicePixelRatio, 2);
            if (node.width !== Math.round(w * k)) Object.assign(node, { width: Math.round(w * k), height: Math.round(h * k) });
            const time = still ? 0 : (now - from) % (2 * (HOLD + MOVE)), half = time % (HOLD + MOVE);
            const eased = 1 - (1 - Math.max(0, half - HOLD) / MOVE) ** 3, mix = time < HOLD + MOVE ? eased : 1 - eased;
            const next = mix > 0.5 ? 1 : 0;
            if (next !== shown) setBad((shown = next));
            const size = h * 1.12, sway = still ? 0 : Math.sin(now / 900) * h * 0.012;
            const at = (i) => [w * 0.5 + (HANDS[0][i][0] * (1 - mix) + HANDS[1][i][0] * mix - 0.46) * size + sway, (HANDS[0][i][1] * (1 - mix) + HANDS[1][i][1] * mix - 0.03) * size];
            const trace = (list) => list.forEach((i, n) => g[n ? 'lineTo' : 'moveTo'](...at(i)));
            g.setTransform(k, 0, 0, k, 0, 0);
            g.clearRect(0, 0, w, h);
            g.lineCap = g.lineJoin = 'round';
            // La mano: carne en rojo; el brazo sigue hasta el borde
            const [wx, wy] = at(0);
            g.strokeStyle = g.fillStyle = '#a3170d';
            g.beginPath();
            g.lineWidth = size * 0.17;
            g.moveTo(wx, wy);
            g.lineTo(wx, h * 1.2);
            g.stroke();
            g.beginPath();
            g.lineWidth = size * 0.1;
            trace(PALM);
            g.closePath();
            g.fill();
            g.stroke();
            for (const finger of FINGERS) {
                g.beginPath();
                g.strokeStyle = '#6d0d07';
                g.lineWidth = size * 0.088;
                trace(finger);
                g.stroke();
                g.beginPath();
                g.strokeStyle = '#c4241a';
                g.lineWidth = size * 0.07;
                trace(finger);
                g.stroke();
            }
            // Lo que lee Skynet
            g.strokeStyle = g.fillStyle = '#fff1ee';
            g.lineWidth = 1.5;
            g.beginPath();
            trace(PALM);
            g.closePath();
            FINGERS.forEach(trace);
            g.stroke();
            g.beginPath();
            for (let i = 0; i < 21; i++) {
                const [x, y] = at(i);
                g.moveTo(x + 2.5, y);
                g.arc(x, y, 2.5, 0, 7);
            }
            g.fill();
            if (!still) raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, []);
    return (
        <div className={s.view} data-bad={bad || undefined} aria-hidden="true">
            <canvas ref={canvas} />
            <span className={s.sign}>{signs[bad][0]}</span>
            <strong>{signs[bad][1]}</strong>
        </div>
    );
}

function wasSeen() {
    try {
        return localStorage.getItem(KEY) === CURRENT;
    } catch {
        return false;
    }
}

// Novedad de la web: sale una vez por navegador al llegar al panel
export default function News() {
    const { language } = useLanguage();
    const [open, setOpen] = useState(() => !wasSeen());
    const dialog = useRef(null);
    const x = TEXT[language] ?? TEXT.es;

    useEffect(() => {
        if (!open) return;
        dialog.current.showModal();
        tone(300, { to: 1500, time: 0.16, volume: 0.1, type: 'triangle' });
    }, [open]);

    if (!open) return null;
    const done = () => {
        try {
            localStorage.setItem(KEY, CURRENT);
        } catch {
            // Sin almacenamiento, volverá a salir en la próxima visita
        }
    };
    return (
        <dialog ref={dialog} className={s.news} aria-labelledby="news-title" aria-describedby="news-text" onClose={() => (done(), setOpen(false))}>
            <Hand signs={x.signs} />
            <div className={s.body}>
                <h2 id="news-title">{x.title}</h2>
                <p id="news-text">{x.text}</p>
                <p>{x.hint}</p>
                <p className={s.privacy}>{x.privacy}</p>
                <div className={s.choices}>
                    <Btn tone="primary" size="big" href="/vision" reload onClick={done}>
                        {x.go}
                    </Btn>
                    <Btn size="big" onClick={() => dialog.current.close()}>
                        {x.later}
                    </Btn>
                </div>
            </div>
        </dialog>
    );
}
