'use client';

import dynamic from 'next/dynamic';
import { useFeed } from '../context/useFeed';
import { useLanguage } from '../context/LanguageContext';
import s from './dash.module.css';

const TacticalMap = dynamic(() => import('./TacticalMap'), { ssr: false });
const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const TEXT = {
    es: { figure: 'Endoesqueleto T-800 girando sobre su eje', spec: 'Cyberdyne Systems modelo 101', around: 'Entorno de', guess: 'ubicación no compartida', cells: 'células activas', cell: 'Resistencia', unit: 'Unidad propia' },
    en: { figure: 'T-800 endoskeleton turning on its axis', spec: 'Cyberdyne Systems Model 101', around: 'Around', guess: 'location not shared', cells: 'active cells', cell: 'Resistance', unit: 'Own unit' }
};

export function Situation() {
    const { cells, zone } = useFeed();
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    if (!zone.places.length) return null;
    return (
        <>
            <p className={s.readout}>
                <strong>
                    {x.around} {zone.places[0].name}
                </strong>
                {cells.length} {x.cells}
                {zone.exact ? '' : `, ${x.guess}`}
            </p>
            <p className={s.legend}>
                <span>
                    <i />
                    {x.cell}
                </span>
                <span>
                    <i data-unit="" />
                    {x.unit}
                </span>
            </p>
        </>
    );
}

export default function GlobalThreatMap() {
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    return (
        <div className={s.split}>
            <div className={s.figure}>
                <T800 label={x.figure} />
                <p className={s.figureInfo}>
                    <strong>T-800</strong>
                    <span>{x.spec}</span>
                </p>
            </div>
            <div className={s.map}>
                <div>
                    <TacticalMap />
                </div>
                <Situation />
            </div>
        </div>
    );
}
