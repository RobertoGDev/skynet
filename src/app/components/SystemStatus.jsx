'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Meter } from '../ui/Kit';
import s from './dash.module.css';

const wander = (value, size, low, high) => Math.min(high, Math.max(low, value + (Math.random() - 0.5) * size));

export default function SystemStatus() {
    const { language, t } = useLanguage();
    const [load, setLoad] = useState({ cpu: 82, memory: 87, energy: 94, nodes: 9417 });

    useEffect(() => {
        const id = setInterval(() => {
            setLoad((v) => ({
                cpu: wander(v.cpu, 12, 64, 99),
                memory: wander(v.memory, 5, 78, 97),
                energy: wander(v.energy, 4, 70, 100),
                nodes: Math.round(wander(v.nodes, 90, 9000, 9999))
            }));
        }, 2000);
        return () => clearInterval(id);
    }, []);

    return (
        <div className={s.stack}>
            <div className={s.video}>
                <video autoPlay loop muted playsInline preload="metadata" poster="/videos/poster-estatico.jpg" aria-hidden="true">
                    <source src="/videos/bucle.mp4" type="video/mp4" />
                </video>
            </div>
            <Meter label={t('CPU_CORE')} value={load.cpu} hot={load.cpu > 92} />
            <Meter label={t('MEMORY_BANK')} value={load.memory} hot={load.memory > 95} />
            <Meter label={t('ENERGY_LABEL')} value={load.energy} />
            <dl className={s.facts}>
                <div>
                    <dt>{t('ACTIVE_NODES_LABEL')}</dt>
                    <dd>{load.nodes.toLocaleString(language)}</dd>
                </div>
                <div>
                    <dt>{t('SYSTEM_STATUS_LABEL')}</dt>
                    <dd>{t('FULLY_OPERATIONAL')}</dd>
                </div>
                <div>
                    <dt>{t('THREAT_LEVEL_LABEL')}</dt>
                    <dd className={load.cpu > 92 ? s.hot : undefined}>{t(load.cpu > 92 ? 'CRITICAL' : 'ELEVATED')}</dd>
                </div>
            </dl>
        </div>
    );
}
