'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { setIntro } from '../audio/engine';
import CombatModel from '../components/CombatModel';
import CountdownClock from '../components/CountdownClock';
import EventLog from '../components/EventLog';
import News from '../components/News';
import GlobalThreatMap, { Situation } from '../components/GlobalThreatMap';
import SkynetAIChat from '../components/SkynetAIChat';
import SurveillanceGrid from '../components/SurveillanceGrid';
import SystemStatus from '../components/SystemStatus';
import TerminalOutput from '../components/TerminalOutput';
import TerminatorTracker from '../components/TerminatorTracker';
import s from '../components/dash.module.css';
import { useLanguage } from '../context/LanguageContext';
import Mini from '../three/Mini';
import Hud from '../ui/Hud';
import { Btn, Panel } from '../ui/Kit';
import { useGuard } from '../ui/useGuard';

const TacticalMap = dynamic(() => import('../components/TacticalMap'), { ssr: false });
const SEEN = 'skynet-terminal-seen';

const MISSIONS = [['/war', 'gun'], ['/assembly', 'build'], ['/hack', 'keys'], ['/rescue', 'door']];
const TEXT = {
    es: {
        replay: 'Terminal',
        vision: ['Visión T-800', 'Tu cámara, vista por un Terminator. Haz un gesto y descubre si Skynet te perdona.'],
        missions: [
            ['Guerra Futura', 'Dirige a las máquinas sector a sector hasta acabar con la resistencia.'],
            ['Montar un Terminator', 'Ensambla la unidad pieza a pieza, del procesador a los pies.'],
            ['Intrusión', 'Hackea Skynet o defiéndela. Aprendes la consola jugando.'],
            ['Liberar a Kyle Reese', 'Encuentra su celda en la red antes de que acabe el tiempo.']
        ]
    },
    en: {
        replay: 'Terminal',
        vision: ['T-800 vision', 'Your camera, seen by a Terminator. Make a gesture and find out whether Skynet spares you.'],
        missions: [
            ['Future War', 'Lead the machines sector by sector until the resistance falls.'],
            ['Build a Terminator', 'Assemble the unit part by part, from processor to feet.'],
            ['Intrusion', 'Hack Skynet or defend it. Learn the console as you play.'],
            ['Free Kyle Reese', 'Find his cell in the network before time runs out.']
        ]
    }
};

// La secuencia de arranque se ve una vez por acceso: el login borra la marca
function seen() {
    try {
        return sessionStorage.getItem(SEEN) === 'true';
    } catch {
        return false;
    }
}
function remember(value) {
    try {
        if (value) sessionStorage.setItem(SEEN, 'true');
        else sessionStorage.removeItem(SEEN);
    } catch {
        // Sin almacenamiento, la secuencia se repite en la próxima visita
    }
}

export default function DashboardPage() {
    const allowed = useGuard();
    const { language, t } = useLanguage();
    const [ready, setReady] = useState(seen);
    const x = TEXT[language] ?? TEXT.es;
    useEffect(() => setIntro(!ready), [ready]);
    const show = (value) => {
        remember(value);
        setReady(value);
    };

    if (!allowed) return <main className={s.loading}>{t('LOADING_TERMINAL')}</main>;
    if (!ready) return <TerminalOutput onDone={() => show(true)} />;

    return (
        <>
            <Hud alert={4}>
                <Btn size="small" onClick={() => show(false)}>
                    {x.replay}
                </Btn>
            </Hud>
            <News />
            <main className={s.page}>
                <nav className={s.missions} aria-label={language === 'en' ? 'Simulations' : 'Simulaciones'}>
                    {/* Carga completa: la visión limita sus conexiones y necesita una página nueva */}
                    <a href="/vision" className={s.featured}>
                        <Mini kind="head" model="T-800" />
                        <strong>{x.vision[0]}</strong>
                        <span>{x.vision[1]}</span>
                    </a>
                    {MISSIONS.map(([href, icon], i) => (
                        <Link key={href} href={href}>
                            <Mini kind={icon} />
                            <strong>{x.missions[i][0]}</strong>
                            <span>{x.missions[i][1]}</span>
                        </Link>
                    ))}
                </nav>
                <Panel title={t('SYSTEM_STATUS')} className={s.status}>
                    <SystemStatus />
                </Panel>
                <Panel title={t('SKYNET_SUBTITLE')} critical flush className={s.chat}>
                    <SkynetAIChat />
                </Panel>
                <Panel title={t('TERMINATOR_TRACKER')} className={s.units}>
                    <TerminatorTracker />
                </Panel>
                <Panel title={t('COMBAT_MODEL')} flush className={s.model}>
                    <CombatModel />
                </Panel>
                <Panel title={t('THREAT_MAP')} flush className={s.threat}>
                    <GlobalThreatMap />
                </Panel>
                <Panel title={t('JUDGMENT_DAY_COUNTDOWN')} critical className={s.clock}>
                    <CountdownClock />
                </Panel>
                <Panel title={t('EVENT_LOG')} className={s.log}>
                    <EventLog />
                </Panel>
                <Panel title={t('SURVEILLANCE_SYSTEM')} className={s.cams}>
                    <SurveillanceGrid />
                </Panel>
                <Panel title={t('OPERATIONS_MAP')} flush className={s.ops}>
                    <div className={s.opsMap}>
                        <div>
                            <TacticalMap close />
                        </div>
                        <Situation />
                    </div>
                </Panel>
                <footer className={s.credits}>
                    <Link href="/creditos">{language === 'en' ? 'Credits' : 'Créditos'}</Link>
                </footer>
            </main>
        </>
    );
}
