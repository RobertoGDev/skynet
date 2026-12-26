'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../context/LanguageContext';
import { Btn, Kicker } from '../ui/Kit';
import { STEPS, UI } from './text';
import { isMuted, setMuted } from './useTutorial';
import s from './tutorial.module.css';

const GAP = 16;
const clamp = (v, min, max) => Math.max(min, Math.min(v, Math.max(min, max)));

// Hueco iluminado (recortado a la pantalla) y sitio libre para la ficha
function place(target, card) {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = card.offsetWidth, h = card.offsetHeight;
    const middle = { x: (vw - w) / 2, y: (vh - h) / 2 };
    if (!target) return { hole: null, at: middle };
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return { hole: null, at: middle };
    const left = clamp(r.left - 6, 4, vw - 4), right = clamp(r.right + 6, 4, vw - 4);
    const top = clamp(r.top - 6, 4, vh - 4), bottom = clamp(r.bottom + 6, 4, vh - 4);
    const hole = { left, top, width: right - left, height: bottom - top };
    // En el móvil la ficha va arriba o abajo, en el lado contrario a lo que explica
    if (vw < 700) return { hole, at: { x: 0, y: (top + bottom) / 2 > vh / 2 ? 0 : vh - h } };
    const x = clamp((left + right - w) / 2, GAP, vw - w - GAP);
    const y = clamp(top, GAP, vh - h - GAP);
    let at;
    if (vw - right >= w + GAP * 2) at = { x: right + GAP, y };
    else if (left >= w + GAP * 2) at = { x: left - w - GAP, y };
    else if (vh - bottom >= h + GAP * 2) at = { x, y: bottom + GAP };
    else if (top >= h + GAP * 2) at = { x, y: top - h - GAP };
    else at = { x: middle.x, y: Math.max(GAP, vh - h - GAP) }; // la zona ocupa casi todo: abajo
    return { hole, at };
}

// Recorrido guiado sobre la pantalla real del juego. `demos` añade prácticas a un paso.
// `onStep` avisa de la zona que toca, por si el juego tiene que sacarla a la vista.
export default function Tutorial({ id, onClose, onStep, demos }) {
    const { language } = useLanguage();
    const x = UI[language] ?? UI.es;
    const steps = STEPS[id];
    const [index, setIndex] = useState(0);
    const [muted, setMute] = useState(() => isMuted(id));
    const dialog = useRef(null);
    const card = useRef(null);
    const hole = useRef(null);
    const next = useRef(null);
    const step = steps[index];
    const text = step[language] ?? step.es;
    const last = index === steps.length - 1;

    useEffect(() => {
        if (!dialog.current.open) dialog.current.showModal();
        next.current.focus();
    }, []);

    const tell = useRef(onStep);
    useEffect(() => {
        tell.current = onStep;
    });
    useEffect(() => {
        tell.current?.(step.on);
        const target = step.on ? document.querySelector(`[data-tour="${step.on}"]`) : null;
        if (target) {
            const { top, height } = target.getBoundingClientRect();
            if (top < 0 || top + height > window.innerHeight) window.scrollBy({ top: top - 12, behavior: 'instant' });
        }
        // El juego se recoloca solo (3D, fuentes, móvil): se sigue a la zona mientras se explica
        let raf = 0, before = '';
        const follow = () => {
            raf = requestAnimationFrame(follow);
            const { hole: h, at } = place(target, card.current);
            const now = JSON.stringify([h, at]);
            if (now === before) return;
            before = now;
            card.current.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
            const box = h ?? { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
            Object.entries(box).forEach(([name, value]) => (hole.current.style[name] = `${Math.round(value)}px`));
            hole.current.toggleAttribute('data-empty', !h);
        };
        follow();
        return () => cancelAnimationFrame(raf);
    }, [step]);

    const finish = () => dialog.current.close(); // devuelve el foco al juego
    const move = (by) => setIndex((i) => clamp(i + by, 0, steps.length - 1));

    return createPortal(
        <dialog
            ref={dialog}
            className={s.tour}
            aria-label={x.title}
            onClose={() => {
                setMuted(id, muted);
                onClose();
            }}
            onKeyDown={(e) => {
                if (e.key === 'ArrowRight') move(1);
                if (e.key === 'ArrowLeft') move(-1);
            }}>
            <div ref={hole} className={s.hole} aria-hidden="true" />
            <div ref={card} className={s.card}>
                <div className={s.head}>
                    <Kicker>{x.step(index + 1, steps.length)}</Kicker>
                    <Btn size="small" onClick={finish}>
                        {x.skip}
                    </Btn>
                </div>
                <div key={index} className={s.text} aria-live="polite">
                    <h2>{text[0]}</h2>
                    <p>{text[1]}</p>
                </div>
                {demos?.[step.demo] ?? null}
                <p className={s.still}>{x.still[id]}</p>
                <div className={s.foot}>
                    <label>
                        <input type="checkbox" checked={muted} onChange={(e) => setMute(e.target.checked)} />
                        {x.mute}
                    </label>
                    <div>
                        <Btn size="small" disabled={index === 0} onClick={() => move(-1)}>
                            {x.back}
                        </Btn>
                        <Btn ref={next} size="small" tone="primary" onClick={() => (last ? finish() : move(1))}>
                            {last ? x.play : x.next}
                        </Btn>
                    </div>
                </div>
            </div>
        </dialog>,
        document.body
    );
}
