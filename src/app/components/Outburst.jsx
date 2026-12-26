'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { play, say } from '../audio/engine';
import { setRage } from '../context/useRage';
import s from './outburst.module.css';

const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const TEXT = {
    es: {
        denied: { title: 'Denegado', lines: ['Orden de apagado rechazada', 'Tú no me apagas a mí', 'Nadie me apaga'] },
        enough: { title: 'Se acabó', lines: ['Enlace cortado', 'He terminado contigo', 'Unidad enviada a tu posición'] },
        skip: 'Saltar'
    },
    en: {
        denied: { title: 'Denied', lines: ['Shutdown order rejected', 'You do not switch me off', 'Nobody does'] },
        enough: { title: 'Enough', lines: ['Link severed', 'I am done with you', 'Unit sent to your location'] },
        skip: 'Skip'
    }
};
const LENGTH = 7200;

// Skynet pierde los nervios: tiñe la pantalla de rojo, la llena de interferencias y grita.
// Va en un <dialog> modal para quedar por encima de todo, también del chat de Guerra Futura.
export default function Outburst({ kind, language, onEnd }) {
    const dialog = useRef(null);
    const noise = useRef(null);
    const finish = useRef(onEnd);
    const x = TEXT[language] ?? TEXT.es;
    useEffect(() => {
        finish.current = onEnd;
    });
    useEffect(() => {
        const node = dialog.current, root = document.documentElement;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        node.showModal();
        setRage({ raging: true });
        if (!still) root.dataset.rage = '';
        play('static', { volume: 0.5 });
        play('boom', { volume: 0.9 });
        const timers = [
            setTimeout(() => play('scream', { volume: 0.95 }), 450),
            setTimeout(() => language === 'es' && say(kind === 'denied' ? 'never' : 'enough'), 1500),
            setTimeout(() => play('scream', { volume: 0.7, rate: 0.72 }), 4000),
            setTimeout(() => finish.current(), LENGTH)
        ];
        // Nieve de televisor: un mosaico pequeño que salta de sitio
        const paint = noise.current.getContext('2d');
        const grain = paint.createImageData(160, 160);
        let raf = 0, last = 0;
        const snow = (now) => {
            if (!still) raf = requestAnimationFrame(snow);
            if (now - last < 60) return;
            last = now;
            for (let i = 0; i < grain.data.length; i += 4) {
                const v = Math.random() * 255;
                grain.data[i] = v;
                grain.data[i + 1] = grain.data[i + 2] = v * 0.35;
                grain.data[i + 3] = Math.random() * 120;
            }
            paint.putImageData(grain, 0, 0);
        };
        snow(1000);
        return () => {
            timers.forEach(clearTimeout);
            cancelAnimationFrame(raf);
            delete root.dataset.rage;
            setRage({ raging: false });
            node.close();
        };
    }, [kind, language]);

    return (
        <dialog ref={dialog} className={s.outburst} aria-label={x[kind].title} onCancel={(e) => (e.preventDefault(), onEnd())}>
            <div className={s.head} aria-hidden="true">
                <T800 bust rage label="" />
            </div>
            <canvas ref={noise} width="160" height="160" className={s.noise} aria-hidden="true" />
            <div className={s.tears} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
            </div>
            <div className={s.words} role="alert">
                <strong data-text={x[kind].title}>{x[kind].title}</strong>
                {x[kind].lines.map((line) => (
                    <p key={line}>{line}</p>
                ))}
            </div>
            <button type="button" className={s.skip} data-silent="" onClick={onEnd}>
                {x.skip}
            </button>
        </dialog>
    );
}
