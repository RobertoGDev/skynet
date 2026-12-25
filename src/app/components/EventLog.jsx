'use client';

import { kmFrom, useFeed } from '../context/useFeed';
import { useLanguage } from '../context/LanguageContext';
import s from './dash.module.css';

const TEXT = {
    es: {
        THREAT: (e, t) => `Célula de la resistencia detectada en ${e.place.name}: ${t(e.area)}.`,
        COMBAT: (e, t) => `${e.unit.model} en combate en ${e.place.name}: ${t(e.area)}.`,
        SECURED: (e, t) => `Zona limpia en ${e.place.name}: ${t(e.area)}.`,
        DEPLOYED: (e) => `${e.unit.model} desplegado en ${e.place.name}. Inicia patrulla.`
    },
    en: {
        THREAT: (e, t) => `Resistance cell detected in ${e.place.name}: ${t(e.area)}.`,
        COMBAT: (e, t) => `${e.unit.model} engaged in ${e.place.name}: ${t(e.area)}.`,
        SECURED: (e, t) => `Area cleared in ${e.place.name}: ${t(e.area)}.`,
        DEPLOYED: (e) => `${e.unit.model} deployed to ${e.place.name}. Patrol started.`
    }
};

export default function EventLog() {
    const { events, zone } = useFeed();
    const { language, t } = useLanguage();
    const text = TEXT[language] ?? TEXT.es;

    return (
        <ol className={s.events} tabIndex={0} aria-label={t('EVENT_LOG')}>
            {events.map((event) => (
                <li key={event.id} data-hot={event.level >= 4 || undefined}>
                    <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleTimeString(language)}</time>
                    <p>{text[event.key](event, t)}</p>
                    <span>{kmFrom(zone, event.place)} km</span>
                </li>
            ))}
        </ol>
    );
}
