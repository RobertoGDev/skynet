'use client';

import { useEffect, useRef } from 'react';
import { readVoice } from '../audio/engine';

const TONES = ['#ffffff', '#ff2e1c', '#5fe3f5'];

// La voz de Skynet hecha interferencia: barras horizontales que se rompen al hablar.
// `anger` va de 0 a 1 y tiñe las líneas de rojo.
export default function VoiceLines({ anger = 0, className }) {
    const canvas = useRef(null);
    const mood = useRef(anger);
    useEffect(() => {
        mood.current = anger;
    }, [anger]);
    useEffect(() => {
        const node = canvas.current, paint = node.getContext('2d'), bands = new Uint8Array(128);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        let raf = 0, last = 0, power = 0, seen = true;
        const noise = (n) => {
            const v = Math.sin(n * 127.1) * 43758.5453;
            return v - Math.floor(v);
        };
        const draw = (now) => {
            raf = seen && !document.hidden ? requestAnimationFrame(draw) : 0;
            if (now - last < 33) return;
            last = now;
            const ratio = Math.min(devicePixelRatio, 2), w = Math.round(node.clientWidth * ratio), h = Math.round(node.clientHeight * ratio);
            if (!w || !h) return;
            if (node.width !== w || node.height !== h) Object.assign(node, { width: w, height: h });
            const live = readVoice(bands);
            let sum = 0;
            for (let i = 2; i < 60; i++) sum += live ? bands[i] : 0;
            power += (Math.min(1, sum / 58 / 105) - power) * 0.5;
            paint.clearRect(0, 0, w, h);
            const step = 3 * ratio, rows = Math.floor(h / step), beat = still ? 1 : Math.floor(now / 66);
            for (let r = 0; r < rows; r++) {
                const from = Math.abs(r / rows - 0.5) * 2; // 0 en el centro, 1 en los bordes
                const band = (live ? bands[2 + Math.floor(from * 56)] : 0) / 255;
                const idle = Math.exp(-from * from * 60) * 0.5 + (noise(r + beat * 0.37) > 0.985 ? 0.3 : 0);
                const force = Math.max(idle * (1 - power * 0.6), band * (1.15 - from * 0.55) * (0.6 + power));
                if (force < 0.04) continue;
                // Cada línea son varios tramos sueltos, con el color partido como una señal rota
                const bits = 1 + Math.floor(noise(r * 3.1 + beat) * 4);
                for (let b = 0; b < bits; b++) {
                    const seed = r * 17.3 + b * 5.7 + beat * (0.3 + power);
                    const wide = w * force * (0.12 + noise(seed) * 0.6);
                    const x = w / 2 + (noise(seed + 9) - 0.5) * w * force * 0.9 - wide / 2;
                    const pick = noise(seed + 4), red = 0.3 + mood.current * 0.55;
                    paint.fillStyle = TONES[pick < red ? 1 : pick < red + (1 - red) * 0.55 ? 0 : 2];
                    paint.globalAlpha = Math.min(1, 0.25 + force * 0.95);
                    paint.fillRect(x, r * step, wide, Math.max(1, ratio * (noise(seed + 2) > 0.8 ? 2 : 1)));
                }
            }
            paint.globalAlpha = 1;
        };
        const wake = () => {
            if (!raf && seen && !document.hidden) raf = requestAnimationFrame(draw);
        };
        const watch = new IntersectionObserver(([e]) => {
            seen = e.isIntersecting;
            wake();
        });
        watch.observe(node);
        document.addEventListener('visibilitychange', wake);
        wake();
        return () => {
            cancelAnimationFrame(raf);
            watch.disconnect();
            document.removeEventListener('visibilitychange', wake);
        };
    }, []);
    return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
