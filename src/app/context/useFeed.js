'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { distanceKm } from '../../lib/geo.js';
import { pick, useZone } from './useZone';

// Situación táctica común: el mapa de amenazas, el de operaciones, el rastreador y el
// registro leen los mismos contactos, colocados junto a poblaciones reales cercanas.
const AREAS = ['UNDERGROUND_BUNKER', 'INDUSTRIAL_ZONE', 'SHOPPING_MALL', 'OLD_MILITARY_BASE', 'ABANDONED_COMPLEX', 'HISTORIC_CENTER'];
const MODELS = ['T-800', 'T-600', 'T-X', 'T-1000', 'T-800', 'T-600'];
const LIMIT = 14;
let state = { units: [], cells: [], events: [] };
let zoneKey = null;
let places = [];
let users = 0;
let timer = 0;
let serial = 0;
const listeners = new Set();

// Punto a menos de 1,5 km del centro de la población
function near(place) {
    const r = 1.5 * Math.sqrt(Math.random());
    const a = Math.random() * 2 * Math.PI;
    return { lat: place.lat + (r * Math.sin(a)) / 111.2, lon: place.lon + (r * Math.cos(a)) / (111.2 * Math.max(0.05, Math.cos((place.lat * Math.PI) / 180))) };
}

function makeCell(place) {
    return { id: ++serial, place, area: pick(AREAS), level: 1 + Math.floor(Math.random() * 5), ...near(place) };
}

function report(key, data) {
    return { id: ++serial, key, at: Date.now(), ...data };
}

function reset(zone) {
    places = zone.places;
    const spots = [...places];
    state = {
        units: MODELS.map((model, i) => {
            const place = spots[(i * 3) % spots.length];
            return { id: i + 1, model, place, energy: 62 + Math.floor(Math.random() * 38), mission: pick(['HUNTING', 'PATROL', 'STANDBY']), ...near(place) };
        }),
        cells: spots.slice(0, 9).map(makeCell),
        events: []
    };
    for (let i = 0; i < 4; i++) step();
}

// Un suceso cada pocos segundos: cambia el mapa y deja constancia en el registro
function step() {
    const { units, cells } = state;
    const roll = Math.random();
    let event;
    let next = { units, cells };
    if (roll < 0.35 && cells.length < 12) {
        const cell = makeCell(pick(places));
        next = { units, cells: [...cells, cell] };
        event = report('THREAT', { place: cell.place, area: cell.area, level: cell.level });
    } else if (roll < 0.7) {
        const unit = pick(units);
        const target = pick(cells.length ? cells : [makeCell(pick(places))]);
        const moved = { ...unit, place: target.place, lat: target.lat + 0.004, lon: target.lon + 0.004, mission: 'HUNTING', energy: Math.max(12, unit.energy - 6) };
        next = { units: units.map((u) => (u.id === unit.id ? moved : u)), cells };
        event = report('COMBAT', { unit: moved, place: target.place, area: target.area, level: 4 });
    } else if (roll < 0.88 && cells.length > 5) {
        const gone = pick(cells);
        next = { units, cells: cells.filter((c) => c !== gone) };
        event = report('SECURED', { place: gone.place, area: gone.area, level: 1 });
    } else {
        const unit = pick(units);
        const place = pick(places);
        const moved = { ...unit, place, mission: 'PATROL', energy: 100, ...near(place) };
        next = { units: units.map((u) => (u.id === unit.id ? moved : u)), cells };
        event = report('DEPLOYED', { unit: moved, place, level: 2 });
    }
    state = { ...next, events: [event, ...state.events].slice(0, LIMIT) };
}

const subscribe = (notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
};
const read = () => state;

export function useFeed() {
    const zone = useZone();
    const feed = useSyncExternalStore(subscribe, read, read);
    useEffect(() => {
        if (!zone.places.length) return;
        if (zoneKey !== zone) {
            zoneKey = zone;
            reset(zone);
            listeners.forEach((notify) => notify());
        }
        if (users++ === 0) {
            timer = setInterval(() => {
                if (document.hidden) return;
                step();
                listeners.forEach((notify) => notify());
            }, 5000);
        }
        return () => {
            if (--users === 0) clearInterval(timer);
        };
    }, [zone]);
    return { ...feed, zone };
}

export const kmFrom = (zone, point) => Math.round(distanceKm(zone.center.lat, zone.center.lon, point.lat, point.lon));
