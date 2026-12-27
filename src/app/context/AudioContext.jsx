'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import SoundGate from '../components/SoundGate';
import { isAwake, play, setAmbience, setEnabled, setIntro, stopLoop, unlock } from '../audio/engine';

const KEY = 'skynet-sound';
const MUTED = 'skynet-sound-muted'; // eligió entrar sin sonido en esta pestaña
const ENTRANCES = ['/', '/login'];
const AudioState = createContext(null);

function savedChoice() {
    try {
        return localStorage.getItem(KEY) !== 'off';
    } catch {
        return true;
    }
}

function mutedHere() {
    try {
        return sessionStorage.getItem(MUTED) === 'yes';
    } catch {
        return false;
    }
}

export function AudioProvider({ children }) {
    // Solo se monta en el navegador (LanguageProvider espera al cliente)
    const [isPlaying, setIsPlaying] = useState(savedChoice);
    const { status } = useSession();
    const path = usePathname();
    // En la entrada se pregunta por el sonido y no se monta la página hasta tener respuesta.
    // Si el navegador ya deja sonar (se llega desde otra pantalla), no hace falta.
    const [answered, setAnswered] = useState(mutedHere);
    const asking = !answered && ENTRANCES.includes(path) && !isAwake();

    const choose = (on) => {
        try {
            localStorage.setItem(KEY, on ? 'on' : 'off');
            if (!on) sessionStorage.setItem(MUTED, 'yes');
        } catch {
            // Sin almacenamiento la elección dura lo que la pestaña
        }
        setEnabled(on);
        unlock();
        setIsPlaying(on);
        setAnswered(true);
    };

    // El primer gesto (por ejemplo, pulsar el campo del acceso) da permiso de sonido
    useEffect(() => {
        if (asking) return;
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
    }, [asking]);

    useEffect(() => setEnabled(isPlaying), [isPlaying]);
    useEffect(() => setAmbience(status === 'authenticated' && path !== '/login'), [status, path]);
    // La batería va de la portada al panel, que la corta él mismo; los créditos no la cambian
    useEffect(() => {
        if (asking) return;
        if (path === '/' || path === '/login') setIntro(true);
        else if (path !== '/dashboard' && path !== '/creditos') setIntro(false);
    }, [path, asking]);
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
    return <AudioState.Provider value={value}>{asking ? <SoundGate onChoose={choose} /> : children}</AudioState.Provider>;
}

export function useAudio() {
    const context = useContext(AudioState);
    if (!context) throw new Error('useAudio debe usarse dentro de AudioProvider');
    return context;
}
