'use client';

import { useSyncExternalStore } from 'react';

// Línea temporal elegida: decide la personalidad de Skynet en el chat y la skin de la interfaz.
export const TIMELINES = [
    { id: 't2', name: 'Judgment Day' },
    { id: 'rotm', name: 'Rise of the Machines' },
    { id: 'salvation', name: 'Salvation' }
];
const KEY = 'skynet-timeline';
const listeners = new Set();
let memory = null;

function read() {
    if (memory) return memory;
    let saved = null;
    try {
        saved = localStorage.getItem(KEY);
    } catch {
        // Almacenamiento bloqueado: se usa la línea temporal por defecto
    }
    memory = TIMELINES.some((x) => x.id === saved) ? saved : 't2';
    return memory;
}

export function setTimeline(id) {
    memory = id;
    try {
        localStorage.setItem(KEY, id);
    } catch {
        // Sin almacenamiento la elección dura lo que dure la pestaña
    }
    listeners.forEach((notify) => notify());
}

function subscribe(notify) {
    listeners.add(notify);
    return () => listeners.delete(notify);
}

export function useTimeline() {
    return useSyncExternalStore(subscribe, read, () => 't2');
}
