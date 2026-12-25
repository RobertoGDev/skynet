import { useCallback, useState } from 'react';

const keyOf = (id) => `skynet-tutorial-${id}`;
export function isMuted(id) {
    try {
        return localStorage.getItem(keyOf(id)) === 'off';
    } catch {
        return false;
    }
}
export function setMuted(id, off) {
    try {
        if (off) localStorage.setItem(keyOf(id), 'off');
        else localStorage.removeItem(keyOf(id));
    } catch {
        // Sin almacenamiento, el tutorial vuelve a salir
    }
}

// Salta al empezar salvo que el jugador lo haya desactivado. Mientras `open`, el juego se detiene.
export function useTutorial(id, auto = true) {
    const [open, setOpen] = useState(() => auto && typeof window !== 'undefined' && !isMuted(id));
    const show = useCallback(() => setOpen(true), []);
    const close = useCallback(() => setOpen(false), []);
    return { id, open, show, close };
}
