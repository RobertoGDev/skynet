// Datos de GeoNames (CC BY 4.0, geonames.org) a través del paquete all-the-cities
import cities from 'all-the-cities';
import { distanceKm } from './geo.js';

// Las `count` poblaciones más útiles alrededor del punto: el radio crece hasta reunir bastantes
export function nearby(lat, lon, count = 24) {
    const measured = [];
    for (const { name, population, loc } of cities) {
        if (/^city cent(er|re)$/i.test(name)) continue;
        const [cityLon, cityLat] = loc.coordinates;
        if (Math.abs(cityLat - lat) > 6) continue;
        const km = distanceKm(lat, lon, cityLat, cityLon);
        if (km < 600) measured.push({ name, population, lat: cityLat, lon: cityLon, km });
    }
    const radius = [20, 45, 90, 200, 600].find((r) => measured.filter((p) => p.km <= r).length >= 12) ?? 600;
    const inside = measured.filter((p) => p.km <= radius).sort((a, b) => a.km - b.km);
    if (!inside.length) return [];
    // Da nombre a la zona la mayor población a menos de 5 km (o la más cercana); el resto, las más pobladas
    const close = inside.filter((p) => p.km <= 5);
    const home = close.length ? close.reduce((a, b) => (b.population > a.population ? b : a)) : inside[0];
    const others = inside.filter((p) => p !== home);
    const unique = new Map();
    others.sort((a, b) => b.population - a.population).forEach((p) => p.name !== home.name && !unique.has(p.name) && unique.set(p.name, p));
    return [home, ...[...unique.values()].slice(0, count - 1)].map(({ name, lat: y, lon: x, km }) => ({ name, lat: y, lon: x, km: Math.round(km * 10) / 10 }));
}
