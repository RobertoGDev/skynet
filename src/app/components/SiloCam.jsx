'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useLanguage } from '../context/LanguageContext';
import s from './dash.module.css';

// Cámaras fijas de los silos: la foto no cambia, pero el humo sale de las bocas de los
// misiles, las balizas laten y el reloj corre. Coordenadas en tanto por uno de la imagen.
const CAMS = {
    1: {
        src: '/images/silonuclear1.jpg',
        name: 'SILO CAM 4',
        vents: [[0.35, 0.88, 0.2], [0.5, 0.6, 0.15], [0.605, 0.45, 0.11], [0.68, 0.37, 0.08], [0.735, 0.31, 0.06]],
        lamps: [[0.094, 0.33], [0.476, 0.17], [0.575, 0.128], [0.92, 0.53], [0.935, 0.264]],
        status: { es: 'INTRUSO DETECTADO', en: 'INTRUDER ALERT' }
    },
    2: {
        src: '/images/silonuclear2.jpg',
        name: 'SILO 4 – CAM 02',
        vents: [[0.29, 0.77, 0.15], [0.37, 0.52, 0.08], [0.5, 0.52, 0.09], [0.66, 0.78, 0.18], [0.63, 0.53, 0.06]],
        lamps: [],
        status: { es: 'LISTO PARA LANZAR', en: 'READY FOR LAUNCH' }
    }
};
let puff = null;
function sprite() {
    if (puff) return puff;
    puff = document.createElement('canvas');
    puff.width = puff.height = 128;
    const c = puff.getContext('2d');
    // Varias manchas blandas juntas: una sola parecería un globo
    for (let i = 0; i < 14; i++) {
        const a = i * 2.4, d = (i / 14) * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 16 + ((i * 7) % 15);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(225,232,234,0.2)');
        g.addColorStop(1, 'rgba(225,232,234,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
    }
    return puff;
}

export default function SiloCam({ id }) {
    const cam = CAMS[id];
    const { language } = useLanguage();
    const smoke = useRef(null);
    const [now, setNow] = useState(null);
    useEffect(() => {
        const tick = () => setNow(new Date());
        const first = setTimeout(tick, 0), every = setInterval(tick, 1000);
        return () => {
            clearTimeout(first);
            clearInterval(every);
        };
    }, []);
    useEffect(() => {
        const node = smoke.current, paint = node.getContext('2d'), soft = sprite();
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const clouds = cam.vents.flatMap(([x, y, size], v) => Array.from({ length: 11 }, (_, i) => ({ x, y, size, age: i / 11, life: 4 + ((i * 3 + v) % 5) * 0.7, lean: ((i * 37 + v * 13) % 100) / 50 - 1, spin: i })));
        let raf = 0, last = 0, seen = true;
        const draw = (time) => {
            raf = seen && !still && !document.hidden ? requestAnimationFrame(draw) : 0;
            if (last && time - last < 40) return;
            const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
            last = time;
            const w = Math.min(900, node.clientWidth), h = node.clientHeight * (w / (node.clientWidth || 1));
            if (!w || !h) return;
            if (node.width !== Math.round(w)) Object.assign(node, { width: Math.round(w), height: Math.round(h) });
            paint.clearRect(0, 0, w, h);
            clouds.forEach((c) => {
                c.age += dt / c.life;
                if (c.age > 1) c.age -= 1;
                const size = w * c.size * (0.45 + c.age * 1.25), wind = Math.sin(time / 2600 + c.spin) * 0.25;
                paint.save();
                paint.globalAlpha = Math.sin(Math.PI * c.age) * 0.62;
                paint.translate(w * (c.x + (c.lean * 0.4 + wind * c.age) * c.size), h * (c.y - c.age * c.size * 1.9));
                paint.rotate(c.spin + c.age * c.lean * 1.4);
                paint.drawImage(soft, -size / 2, -size / 2, size, size);
                paint.restore();
            });
        };
        const watch = new IntersectionObserver(([e]) => {
            seen = e.isIntersecting;
            if (seen && !raf) raf = requestAnimationFrame(draw);
        });
        const wake = () => {
            if (!raf && seen) raf = requestAnimationFrame(draw);
        };
        watch.observe(node);
        document.addEventListener('visibilitychange', wake);
        return () => {
            cancelAnimationFrame(raf);
            watch.disconnect();
            document.removeEventListener('visibilitychange', wake);
        };
    }, [cam]);
    return (
        <figure className={s.silo}>
            <Image src={cam.src} alt="" fill sizes="(max-width: 80rem) 100vw, 34vw" />
            {cam.lamps.map(([x, y], i) => (
                <i key={i} style={{ left: `${x * 100}%`, top: `${y * 100}%`, animationDelay: `${i * -0.4}s` }} />
            ))}
            <canvas ref={smoke} aria-hidden="true" />
            <figcaption>
                <span>{cam.name}</span>
                <time>{now ? `${now.toLocaleDateString(language)} ${now.toLocaleTimeString(language)}` : ''}</time>
                <b>{cam.status[language] ?? cam.status.es}</b>
            </figcaption>
        </figure>
    );
}
