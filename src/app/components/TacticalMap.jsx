'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { kmFrom, useFeed } from '../context/useFeed';
import { useLanguage } from '../context/LanguageContext';

const icon = (html, size) => L.divIcon({ html, iconSize: [size, size], className: '' });
const CELLS = [1, 2, 3, 4, 5].map((level) => {
    const size = 11 + level * 2;
    return icon(`<svg width="${size}" height="${size}" viewBox="0 0 20 20"><path d="M10 1 19 10 10 19 1 10z" fill="rgb(from var(--skynet-red) r g b / ${0.25 + level * 0.12})" stroke="var(--skynet-red)" stroke-width="1.6"/></svg>`, size);
});
const UNIT = icon('<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="var(--ice)" stroke-width="1.6"><path d="M1 6V1h5M16 1h5v5M21 16v5h-5M6 21H1v-5"/><path d="M8 8h6v6H8z" fill="var(--ice)"/></svg>', 22);
const HOME = icon('<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="#fff" stroke-width="1.5"><circle cx="13" cy="13" r="6"/><path d="M13 1v8M13 17v8M1 13h8M17 13h8"/></svg>', 26);

function Frame({ points }) {
    const map = useMap();
    useEffect(() => {
        if (points) map.fitBounds(points, { padding: [28, 28] });
    }, [map, points]);
    return null;
}

// Contactos reales de la zona. `close` se queda en el entorno inmediato.
export default function TacticalMap({ close = false }) {
    const { units, cells, zone } = useFeed();
    const { t } = useLanguage();
    if (!zone.center || !zone.places.length) return <p style={{ padding: '1rem', color: 'var(--dim)' }}>{t('LOADING_GLOBAL_MAP')}</p>;
    const center = [zone.center.lat, zone.center.lon];

    return (
        <MapContainer center={center} zoom={close ? 12 : 10} style={{ height: '100%' }} zoomControl={false} scrollWheelZoom={false}>
            <TileLayer
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                className="dark-tiles"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://www.geonames.org">GeoNames</a>'
            />
            {close ? null : <Frame points={zone.bounds} />}
            {(close ? [1000, 3000, 6000] : [5000, 15000, 30000]).map((radius) => (
                <Circle key={radius} center={center} radius={radius} pathOptions={{ color: '#ff2e1c', weight: 1, dashArray: '2 8', fillOpacity: 0.03, interactive: false }} />
            ))}
            <Marker position={center} icon={HOME} title={zone.places[0].name} />
            {cells.map((cell) => (
                <Marker key={cell.id} position={[cell.lat, cell.lon]} icon={CELLS[cell.level - 1]} title={cell.place.name}>
                    <Popup>
                        <strong>{t('THREAT_TYPE_HUMAN_RESISTANCE')}</strong>
                        <br />
                        {cell.place.name}: {t(cell.area)}, {kmFrom(zone, cell)} km
                    </Popup>
                </Marker>
            ))}
            {units.map((unit) => (
                <Marker key={`u${unit.id}`} position={[unit.lat, unit.lon]} icon={UNIT} title={`${unit.model}, ${unit.place.name}`}>
                    <Popup>
                        <strong>
                            {unit.model}-{String(unit.id).padStart(2, '0')}
                        </strong>
                        <br />
                        {t(unit.mission)}, {unit.place.name}
                    </Popup>
                </Marker>
            ))}
        </MapContainer>
    );
}
