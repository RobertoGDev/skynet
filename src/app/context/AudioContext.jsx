'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { play, setAmbience, setEnabled, setIntro, stopLoop, unlock } from '../audio/engine';

const KEY = 'skynet-sound';
const AudioState = createContext(null);

function savedChoice() {
    try {
        return localStorage.getItem(KEY) !== 'off';
    } catch {
        return true;
    }
}

export function AudioProvider({ children }) {
    // Solo se monta en el navegador (LanguageProvider espera al cliente)
    const [isPlaying, setIsPlaying] = useState(savedChoice);
    const { status } = useSession();
    const path = usePathname();

    // El primer gesto (por ejemplo, pulsar el campo del acceso) da permiso de sonido
    useEffect(() => {
        const gestures = ['pointerdown', 'pointerup', 'keydown'];
        gestures.forEach((g) => window.addEventListener(g, unlock, { capture: true, passive: true }));
        const click = (e) => {
            const target = e.target.closest?.('button:not(:disabled), a[href], select');
            if (target && !target.dataset.silent) play('tick', { volume: 0.35, rate: 0.9 });
        };
        const hover = (e) => {
            if (e.pointerType !== 'mouse') return;
            const target = e.target.closest?.('button:not(:disabled), a[href]');
            if (target && !target.contains(e.relatedTarget)) play('key', { volume: 0.12, rate: 1.6 });
        };
        window.addEventListener('pointerdown', click, { passive: true });
        window.addEventListener('pointerover', hover, { passive: true });
        return () => {
            gestures.forEach((g) => window.removeEventListener(g, unlock, { capture: true }));
            window.removeEventListener('pointerdown', click);
            window.removeEventListener('pointerover', hover);
        };
    }, []);

    useEffect(() => setEnabled(isPlaying), [isPlaying]);
    useEffect(() => setAmbience(status === 'authenticated' && path !== '/login'), [status, path]);
    // La batería va de la portada al panel, que la corta él mismo; los créditos no la cambian
    useEffect(() => {
        if (path === '/' || path === '/login') setIntro(true);
        else if (path !== '/dashboard' && path !== '/creditos') setIntro(false);
    }, [path]);
    // Ninguna alarma sobrevive a un cambio de pantalla
    useEffect(() => () => stopLoop(), [path]);

    const value = useMemo(
        () => ({
            isPlaying,
            toggleAudio() {
                try {
                    localStorage.setItem(KEY, isPlaying ? 'off' : 'on');
                } catch {
                    // Sin almacenamiento la elección dura lo que la pestaña
                }
                setIsPlaying(!isPlaying);
            }
        }),
        [isPlaying]
    );
    return <AudioState.Provider value={value}>{children}</AudioState.Provider>;
}

export function useAudio() {
    const context = useContext(AudioState);
    if (!context) throw new Error('useAudio debe usarse dentro de AudioProvider');
    return context;
}
