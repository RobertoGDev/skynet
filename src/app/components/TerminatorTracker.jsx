'use client';

import { kmFrom, useFeed } from '../context/useFeed';
import { useLanguage } from '../context/LanguageContext';
import s from './dash.module.css';

export default function TerminatorTracker() {
    const { units, zone } = useFeed();
    const { t } = useLanguage();

    return (
        <ul className={s.unitList}>
            {units.map((unit) => (
                <li key={unit.id} data-hunting={unit.mission === 'HUNTING' || undefined}>
                    {/* Retratos del modelo 3D, con el acero de cada serie */}
                    <img src={`/images/units/${unit.model.toLowerCase()}.webp`} alt="" width="126" height="176" />
                    <strong translate="no">
                        {unit.model}-{String(unit.id).padStart(2, '0')}
                    </strong>
                    <span className={s.battery} data-low={unit.energy < 40 || undefined} role="img" aria-label={`${t('ENERGY_LABEL')} ${unit.energy}%`}>
                        {[10, 30, 50, 70, 90].map((v) => (
                            <i key={v} data-on={unit.energy >= v || undefined} />
                        ))}
                    </span>
                    <small>
                        {t(unit.mission)}, {unit.place.name} ({kmFrom(zone, unit)} km)
                    </small>
                </li>
            ))}
        </ul>
    );
}
