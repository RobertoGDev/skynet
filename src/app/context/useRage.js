'use client';

import { useSyncExternalStore } from 'react';

// Ánimo de Skynet, común a toda la pantalla: nivel de enfado (1-5) y si está en pleno arrebato
let state = { level: 1, raging: false };
const listeners = new Set();
const subscribe = (notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
};
export function setRage(change) {
    state = { ...state, ...change };
    listeners.forEach((notify) => notify());
}
const snapshot = () => state;
export const useRage = () => useSyncExternalStore(subscribe, snapshot, snapshot);
