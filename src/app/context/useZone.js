'use client';

import { useEffect, useSyncExternalStore } from 'react';

// Una sola ubicación para todos los mapas, unidades y eventos: así siempre concuerdan.
const FALLBACK = { lat: 40.4168, lon: -3.7038 };
let state = { center: null, places: [], exact: false };
let started = false;
const listeners = new Set();

const locate = () =>
    new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
            () => resolve(null),
            { timeout: 6000, maximumAge: 600_000 }
        );
    });

async function start() {
    started = true;
    const found = await locate();
    const center = found ?? FALLBACK;
    try {
        const res = await fetch(`/api/places?lat=${center.lat.toFixed(2)}&lon=${center.lon.toFixed(2)}`);
        if (!res.ok) throw new Error(`Lugares: ${res.status}`);
        const { places } = await res.json();
        const bounds = places.length ? [
            [Math.min(...places.map((p) => p.lat)), Math.min(...places.map((p) => p.lon))],
            [Math.max(...places.map((p) => p.lat)), Math.max(...places.map((p) => p.lon))]
        ] : null;
        state = { center, places, bounds, exact: found !== null };
    } catch (error) {
        console.error('No se pudieron cargar las poblaciones cercanas:', error);
        started = false; // se reintenta al volver a montar
        state = { center, places: [], exact: found !== null };
    }
    listeners.forEach((notify) => notify());
}

const subscribe = (notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
};
const read = () => state;

export function useZone() {
    const zone = useSyncExternalStore(subscribe, read, read);
    useEffect(() => {
        if (!started) start();
    }, []);
    return zone;
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
