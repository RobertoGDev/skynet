'use client';

import { useLanguage } from '../context/LanguageContext';
import { TIMELINES, setTimeline, useTimeline } from '../context/useTimeline';

export default function TimelineSelector({ className = '' }) {
    const { t } = useLanguage();
    const timeline = useTimeline();

    return (
        <select
            aria-label={t('TIMELINE')}
            title={t('TIMELINE')}
            value={timeline}
            onChange={(e) => setTimeline(e.target.value)}
            className={`bg-black text-red-300 border border-red-600 rounded text-xs h-7 py-0 pl-2 pr-7 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 ${className}`}>
            {TIMELINES.map(({ id, name }) => (
                <option key={id} value={id}>
                    {name}
                </option>
            ))}
        </select>
    );
}
