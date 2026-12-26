'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import SiloCam from './SiloCam';
import s from './dash.module.css';

const START = ((2 * 24 + 3) * 60 + 14) * 60 + 56;

export default function CountdownClock() {
    const { t } = useLanguage();
    const [left, setLeft] = useState(START);
    useEffect(() => {
        const end = Date.now() + START * 1000;
        const id = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
        return () => clearInterval(id);
    }, []);
    const parts = [
        ['DAYS', Math.floor(left / 86400)],
        ['HOURS', Math.floor(left / 3600) % 24],
        ['MINUTES', Math.floor(left / 60) % 60],
        ['SECONDS', left % 60]
    ];
    return (
        <div className={s.countdown}>
            <dl className={s.digits} role="timer">
                {parts.map(([key, value]) => (
                    <div key={key}>
                        <dd>{String(value).padStart(2, '0')}</dd>
                        <dt>{t(key)}</dt>
                    </div>
                ))}
            </dl>
            <div className={s.silos}>
                <SiloCam id={1} />
                <SiloCam id={2} />
            </div>
        </div>
    );
}
