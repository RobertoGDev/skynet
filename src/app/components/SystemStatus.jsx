'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLanguage } from '../context/LanguageContext';
import { useRage } from '../context/useRage';
import { Meter } from '../ui/Kit';
import s from './dash.module.css';

const T800 = dynamic(() => import('../three/T800'), { ssr: false });
// Tramo del vídeo en el que ya tiene los ojos rojos
const RED_FROM = 4.4;
const RED_TO = 6.4;
const wander = (value, size, low, high) => Math.min(high, Math.max(low, value + (Math.random() - 0.5) * size));

export default function SystemStatus() {
    const { language, t } = useLanguage();
    const [load, setLoad] = useState({ cpu: 82, memory: 87, energy: 94, nodes: 9417 });

    // Cuando Skynet estalla, la imagen salta al tramo de ojos rojos y asoma lo que hay debajo
    const { level, raging } = useRage();
    const video = useRef(null);
    useEffect(() => {
        const node = video.current;
        if (!raging || !node) return;
        const hold = () => {
            if (node.currentTime < RED_FROM || node.currentTime > RED_TO) node.currentTime = RED_FROM;
        };
        hold();
        node.addEventListener('timeupdate', hold);
        return () => node.removeEventListener('timeupdate', hold);
    }, [raging]);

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
            <div className={s.video} data-raging={raging || undefined}>
                <video ref={video} autoPlay loop muted playsInline preload="metadata" poster="/videos/poster-estatico.jpg" aria-hidden="true">
                    <source src="/videos/bucle.mp4" type="video/mp4" />
                </video>
                {/* Se prepara antes para que aparezca sin espera */}
                {level >= 4 || raging ? (
                    <div className={s.beneath} aria-hidden="true">
                        <T800 bust rage={raging} label="" />
                    </div>
                ) : null}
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
