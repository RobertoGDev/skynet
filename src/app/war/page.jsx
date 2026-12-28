'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { COST, TEMPORAL_MIN_TURN, isVictory } from '../../lib/game/engine.js';
import { useLanguage } from '../context/LanguageContext';
import { useTimeline } from '../context/useTimeline';
import Share from '../share/Share';
import Hud from '../ui/Hud';
import { UI as TUTORIAL } from '../tutorial/text';
import Tutorial from '../tutorial/Tutorial';
import { useTutorial } from '../tutorial/useTutorial';
import { Btn, Home } from '../ui/Kit';
import { playSfx } from '../utils/sfx';
import OrderPanel from './OrderPanel';
import { TEXT } from './text';
import styles from './war.module.css';

// Three.js y el chat pesan: se cargan solo cuando hacen falta
const Globe = dynamic(() => import('./Globe'), { ssr: false });
const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const SkynetAIChat = dynamic(() => import('../components/SkynetAIChat'), { ssr: false });

const NO_EFFECTS = [];
const MACHINE_MOVES = new Set(['move', 'attack_won', 'attack_lost']);
const VIOLENT = new Set(['attack_won', 'attack_lost', 'raid_held', 'raid_lost', 't1000_kill', 't1000_miss', 'temporal_failed']);
const BAD_NEWS = new Set(['raid_lost', 'attack_lost', 'temporal_failed', 't1000_miss', 'end_core', 'end_grid']);

function soundFor(events, outcome) {
    if (outcome) return isVictory(outcome) ? 'victory' : 'defeat';
    const keys = new Set(events.map((e) => e.key));
    if (keys.has('raid_lost')) return 'alarm';
    if ([...keys].some((k) => VIOLENT.has(k))) return 'combat';
    if (keys.has('scan') || keys.has('scan_connor')) return 'scan';
    return keys.has('build') || keys.has('move') ? 'servo' : 'order';
}

function Ending({ game, record, x, busy, onRestart, onClose }) {
    const dialog = useRef(null);
    useEffect(() => {
        dialog.current.showModal();
    }, []);
    const [title, story] = x.endings[game.outcome];

    return (
        <dialog ref={dialog} className={styles.ending} aria-label={title} data-won={isVictory(game.outcome) || undefined} onClose={onClose}>
            <h2>{title}</h2>
            <p>{story}</p>
            <p className={styles.score}>
                {x.score} <strong>{game.score}</strong>
            </p>
            <p>{x.record(record)}</p>
            <div className={styles.pair}>
                <Btn tone="primary" wide disabled={busy} onClick={onRestart}>
                    {x.restart}
                </Btn>
                <Btn size="small" wide onClick={() => dialog.current.close()}>
                    {x.seeMap}
                </Btn>
                <Share game="war" result={{ title, score: game.score, turn: game.turn, won: isVictory(game.outcome) }} />
                <Home />
            </div>
        </dialog>
    );
}

export default function WarPage() {
    const { status } = useSession();
    const router = useRouter();
    const { language } = useLanguage();
    const timeline = useTimeline();
    const x = TEXT[language] ?? TEXT.es;
    const tour = useTutorial('war');

    const [data, setData] = useState(null); // { game, record }
    const [selected, setSelected] = useState('sf');
    const [effects, setEffects] = useState(NO_EFFECTS);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [endingSeen, setEndingSeen] = useState(false);
    const [sheet, setSheet] = useState('panel'); // hoja abierta en el móvil
    const [chatOpened, setChatOpened] = useState(false);
    const chat = useRef(null);
    const sending = useRef(false);

    useEffect(() => {
        if (status === 'unauthenticated') router.push('/login');
        if (status !== 'authenticated') return;
        const request = new AbortController();
        fetch('/api/game', { signal: request.signal })
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error);
                setData(body);
            })
            .catch((e) => {
                if (e.name !== 'AbortError') setError(e.message);
            });
        return () => request.abort();
    }, [status, router]);

    // Envía una orden. Devuelve true si el servidor la aceptó.
    const act = async (action) => {
        if (sending.current) return false;
        sending.current = true;
        setBusy(true);
        setError(null);
        try {
            const res = await fetch('/api/game', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(action)
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error);

            const seen = action.type === 'new' ? 0 : (data.game.log.at(-1)?.id ?? 0);
            const fresh = body.game.log.filter((e) => e.id > seen);
            setData(body);
            setEffects(fresh.map((e) => ({ from: e.from, to: e.to, machine: MACHINE_MOVES.has(e.key), violent: VIOLENT.has(e.key) })));
            if (action.type === 'new') {
                setSelected('sf');
                setEndingSeen(false);
            } else if (fresh.some((e) => e.key === 'attack_won')) {
                setSelected(action.to);
            }
            playSfx(soundFor(fresh, body.game.outcome));
            return true;
        } catch (e) {
            setError(e.message);
            return false;
        } finally {
            sending.current = false;
            setBusy(false);
        }
    };

    const errorText = error ? (x.errors[error] ?? x.errors.default) : null;

    if (!data) {
        return (
            <main className={styles.boot}>
                <p role="status">{errorText ?? x.loading}</p>
                {errorText ? <Link href="/dashboard">{x.back}</Link> : null}
            </main>
        );
    }

    const { game, record } = data;

    if (!game) {
        return (
            <main className={styles.boot}>
                {/* En pantallas pequeñas no se descarga el modelo */}
                <div className={styles.bootFigure} aria-hidden="true">
                    {window.innerWidth > 960 ? <T800 label="" /> : null}
                </div>
                <div className={styles.bootText}>
                <h1>{x.title}</h1>
                <p>{x.intro}</p>
                <ul>
                    {x.rules.map((rule) => (
                        <li key={rule}>{rule}</li>
                    ))}
                </ul>
                <Btn tone="primary" wide disabled={busy} onClick={() => act({ type: 'new' })}>
                    {x.begin}
                </Btn>
                {errorText ? <p role="alert">{errorText}</p> : null}
                <Link href="/dashboard">{x.back}</Link>
                </div>
            </main>
        );
    }

    const pick = (id) => {
        setSelected(id);
        setSheet('panel');
    };
    const sector = game.sectors.find((s) => s.id === selected);
    const mine = game.sectors.filter((s) => s.owner === 'skynet').length;
    const describe = (s) => (s.owner === 'skynet' ? `${s.t800} T-800, ${s.hk} HK` : s.connor ? x.connorHere : s.force === null ? x.unknown : `${x.force} ${s.force}`);
    const restart = () => {
        if (game.outcome || window.confirm(x.restartConfirm)) act({ type: 'new' });
    };

    return (
        <div className={styles.shell}>
        <Hud playing alert={Math.min(5, 1 + Math.ceil(game.turn / 5))} />
        <main className={styles.war} data-sheet={sheet}>
            <div data-tour="map" className={styles.field} aria-hidden="true" />
            <Globe
                sectors={game.sectors}
                names={x.names}
                selected={selected}
                onSelect={pick}
                effects={effects}
                timeline={timeline}
                fallback={x.noGlobe}
                describe={describe}
            />

            {/* Móvil: marcador fijo y hoja inferior con pestañas */}
            <div className={styles.dock}>
                <p>
                    {[[x.turn, `${game.turn}/${game.maxTurns}`], [x.energy, game.energy], [x.orders, `${game.orders}/3`], [x.sectors, `${mine}/${game.sectors.length}`]].map(([name, value]) => (
                        <span key={name}>
                            {name} <b>{value}</b>
                        </span>
                    ))}
                </p>
                <div>
                    {[['panel', x.names[sector.id]], ['status', x.tabStatus], ['log', x.tabLog]].map(([id, name]) => (
                        <button key={id} type="button" aria-pressed={sheet === id} onClick={() => setSheet(sheet === id ? 'none' : id)}>
                            {name}
                        </button>
                    ))}
                </div>
            </div>

            <header className={styles.top}>
                <h1>{x.title}</h1>
                <Btn
                    size="small"
                    onClick={() => {
                        setChatOpened(true);
                        chat.current.showModal();
                    }}>
                    {x.talk}
                </Btn>
                <Btn size="small" onClick={tour.show}>
                    {TUTORIAL[language].open}
                </Btn>
                <Btn size="small" disabled={busy} onClick={restart}>
                    {x.restart}
                </Btn>
            </header>

            <section data-tour="status" className={styles.status} aria-label={x.turn}>
                <dl>
                    <div>
                        <dt>{x.turn}</dt>
                        <dd>
                            {game.turn}<small>/{game.maxTurns}</small>
                        </dd>
                    </div>
                    <div>
                        <dt>{x.energy}</dt>
                        <dd>
                            {game.energy}<small className={styles.under}>+{game.income} {x.perTurn}</small>
                        </dd>
                    </div>
                    <div>
                        <dt>{x.orders}</dt>
                        <dd>
                            {game.orders}<small>/3</small>
                        </dd>
                    </div>
                    <div>
                        <dt>{x.sectors}</dt>
                        <dd>
                            {mine}<small>/{game.sectors.length}</small>
                        </dd>
                    </div>
                </dl>
                <Btn tone="primary" wide disabled={busy || game.outcome !== null} onClick={() => act({ type: 'endTurn' })}>
                    {x.endTurn}
                </Btn>
                <Btn cost={`E ${COST.temporal}`}
                    
                    size="small" wide
                    disabled={busy || game.outcome !== null || game.orders < 1 || game.temporalUsed || game.turn < TEMPORAL_MIN_TURN || game.energy < COST.temporal}
                    onClick={() => act({ type: 'temporal' })}>
                    {x.temporal} 
                </Btn>
                <p className={styles.hint}>{game.temporalUsed ? x.temporalUsed : x.temporalHint}</p>
                <h2>{x.sectorList}</h2>
                <ul className={styles.sectors}>
                    {game.sectors.map((s) => (
                        <li key={s.id}>
                            <button type="button" data-owner={s.owner} aria-pressed={s.id === selected} onClick={() => setSelected(s.id)}>
                                <span className={styles.pin} aria-hidden="true" />
                                {x.names[s.id]} <small>{describe(s)}</small>
                            </button>
                        </li>
                    ))}
                </ul>
            </section>

            <section data-tour="panel" className={styles.panel} aria-labelledby="sector-name">
                <p className={styles.owner} data-owner={sector.owner}>
                    {sector.owner === 'skynet' ? x.yours : x.enemy}
                </p>
                <h2 id="sector-name">{x.names[sector.id]}</h2>
                {errorText ? (
                    <p className={styles.error} role="alert">
                        {errorText}
                    </p>
                ) : null}
                {game.outcome ? null : (
                    <OrderPanel key={`${sector.id}-${sector.owner}`} sector={sector} game={game} x={x} act={act} busy={busy} onSelect={setSelected} />
                )}
            </section>

            <section data-tour="log" className={styles.log} aria-label={x.log}>
                <h2>{x.log}</h2>
                <ol aria-live="polite" aria-relevant="additions">
                    {game.log
                        .toReversed()
                        .slice(0, 30)
                        .map((e) => (
                            <li key={e.id} data-bad={BAD_NEWS.has(e.key) || undefined}>
                                <span>{String(e.turn).padStart(2, '0')}</span> {x.events[e.key]?.(e, x.names)}
                            </li>
                        ))}
                </ol>
            </section>

            {game.outcome && !endingSeen ? <Ending game={game} record={record} x={x} busy={busy} onRestart={restart} onClose={() => setEndingSeen(true)} /> : null}

            {tour.open ? <Tutorial id="war" onClose={tour.close} onStep={(on) => setSheet(['panel', 'status', 'log'].includes(on) ? on : 'none')} /> : null}

            <dialog ref={chat} className={styles.chat} aria-label={x.talk}>
                <Btn size="small" wide onClick={() => chat.current.close()}>
                    {x.close}
                </Btn>
                <div>{chatOpened ? <SkynetAIChat /> : null}</div>
            </dialog>
        </main>
        </div>
    );
}
