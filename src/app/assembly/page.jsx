'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { hasOwnParts } from '../three/endo';
import { IGNITION, PHASES, afterFault } from '../../lib/assembly/boot.js';
import { DAMAGE, MODELS, STAGES, grade, shuffle, stepsOf } from '../../lib/assembly/data.js';
import { play, say } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import Share from '../share/Share';
import Hud from '../ui/Hud';
import { UI as TUTORIAL } from '../tutorial/text';
import Tutorial from '../tutorial/Tutorial';
import { useTutorial } from '../tutorial/useTutorial';
import { Alert, Btn, Ending, Kicker, Meter, Panel } from '../ui/Kit';
import { useGuard } from '../ui/useGuard';
import { useStopwatch } from '../ui/useStopwatch';
import { clock } from '../../lib/share.js';
import Boot from './Boot';
import s from './assembly.module.css';

const Bed = dynamic(() => import('./Bed'), { ssr: false });
const catalog = (full) => MODELS.map((model) => ({ model, steps: stepsOf(model, full) }));
const CATALOG = { stock: catalog(false), full: catalog(true) };

const TEXT = {
    es: {
        title: 'Cadena de montaje', intro: 'Elige una unidad. Lee qué necesita cada hueco, coge el componente adecuado y cierra los anclajes cuando el cursor pase por la zona iluminada.',
        soon: 'Planos clasificados', soonText: (n) => `Acceso denegado, humano. Skynet aún está forjando el ${n}: su montaje se desbloqueará en una próxima actualización.`,
        choose: 'Montar', boot: 'Arranque', plan: 'Plano', tray: 'Bandeja', integrity: 'Integridad', time: 'Tiempo', step: (a, b) => `Pieza ${a} de ${b}`,
        leave: 'Salir', loading: 'Trayendo la unidad del almacén…', failed: 'No se ha podido cargar la unidad. Comprueba la conexión.', reload: 'Reintentar',
        drag: 'Arrastra la pieza hasta el hueco iluminado o pulsa Colocar. Fuera de ella giras la cámara.', place: 'Colocar', lock: 'Cerrar anclaje', locks: (a, b) => `Anclaje ${a} de ${b}`, lockHint: 'Pulsa cuando el cursor esté en la zona clara',
        missed: 'Anclaje fuera de sitio.', wrong: 'Componente incompatible.', bed: 'Cama de montaje con la unidad tumbada', other: 'Cambiar de unidad',
        won: (n) => `${n} operativo`, wonText: (g, i, t) => `Montaje completado en ${t} con integridad del ${i}%. Calificación ${g}.`, lost: 'Unidad desechada', lostText: 'Demasiados errores: el chasis ya no sirve. Skynet lo manda a fundición.', again: 'Montar otra', retry: 'Repetir'
    },
    en: {
        title: 'Assembly line', intro: 'Choose a unit. Read what each socket needs, pick the right component and close the clamps when the cursor crosses the lit zone.',
        soon: 'Classified blueprints', soonText: (n) => `Access denied, human. Skynet is still forging the ${n}: its assembly unlocks in a future update.`,
        choose: 'Build', boot: 'Boot', plan: 'Blueprint', tray: 'Tray', integrity: 'Integrity', time: 'Time', step: (a, b) => `Part ${a} of ${b}`,
        leave: 'Leave', loading: 'Fetching the unit from storage…', failed: 'The unit could not be loaded. Check your connection.', reload: 'Retry',
        drag: 'Drag the part to the glowing socket or press Place. Drag elsewhere to turn the camera.', place: 'Place', lock: 'Close clamp', locks: (a, b) => `Clamp ${a} of ${b}`, lockHint: 'Press when the cursor is in the bright zone',
        missed: 'Clamp out of place.', wrong: 'Incompatible component.', bed: 'Assembly bed with the unit lying down', other: 'Change unit',
        won: (n) => `${n} online`, wonText: (g, i, t) => `Assembly finished in ${t} at ${i}% integrity. Grade ${g}.`, lost: 'Unit scrapped', lostText: 'Too many mistakes: the chassis is useless. Skynet sends it to the smelter.', again: 'Build another', retry: 'Try again'
    }
};

const BARS = Array.from({ length: 64 }, (_, i) => 30 + ((i * 37) % 70));

// Cierre: un cursor recorre la pista y hay que pararlo en la zona clara
function Lock({ speed, total, done, x, onHit, onMiss }) {
    const track = useRef(null);
    const cursor = useRef(null);
    const at = useRef(0);
    const [zone] = useState(() => 0.16 + Math.random() * 0.52);
    const width = 0.17;

    useEffect(() => {
        let raf = 0;
        const begin = performance.now();
        const run = (now) => {
            const phase = (((now - begin) / 1700) * speed) % 2;
            at.current = phase > 1 ? 2 - phase : phase;
            if (cursor.current) cursor.current.style.transform = `translateX(${at.current * track.current.clientWidth}px)`;
            raf = requestAnimationFrame(run);
        };
        raf = requestAnimationFrame(run);
        return () => cancelAnimationFrame(raf);
    }, [speed]);

    const press = () => (at.current >= zone - 0.012 && at.current <= zone + width + 0.012 ? onHit() : onMiss());
    return (
        <div className={s.lock}>
            <p>
                <strong>{x.locks(done + 1, total)}</strong> {x.lockHint}
            </p>
            <div ref={track} className={s.track} aria-hidden="true">
                {BARS.map((h, i) => (
                    <i key={i} style={{ height: `${h}%` }} data-in={(i / 64 >= zone && i / 64 <= zone + width) || undefined} />
                ))}
                <b ref={cursor} />
            </div>
            <Btn tone="primary" size="big" data-silent="" onClick={press} autoFocus>
                {x.lock}
            </Btn>
        </div>
    );
}

// Anclaje de prueba dentro del tutorial: fallar no cuesta nada
const PRACTICE = {
    es: { hit: 'Anclaje cerrado. Así se hace.', miss: 'Casi. Prueba otra vez.' },
    en: { hit: 'Clamp closed. That is how it is done.', miss: 'Close. Try again.' }
};
function Practice({ x, language, speed }) {
    const [tries, setTries] = useState({ hits: 0, note: null });
    const answer = (note) => {
        play(note === 'hit' ? 'wrench' : 'error', { volume: 0.5 });
        setTries((old) => ({ hits: old.hits + (note === 'hit'), note }));
    };
    return (
        <>
            <Lock key={tries.hits} speed={speed} total={1} done={0} x={x} onHit={() => answer('hit')} onMiss={() => answer('miss')} />
            <p role="status">{tries.note ? PRACTICE[language][tries.note] : ''}</p>
        </>
    );
}

function Workshop({ first, entry, x, language, onLeave, onAgain }) {
    const { model, steps } = entry;
    const tour = useTutorial('assembly', first);
    const [index, setIndex] = useState(0);
    const [held, setHeld] = useState(null); // índice del componente en la grúa
    const [locks, setLocks] = useState(null); // anclajes cerrados, o null si aún no está colocada
    const [integrity, setIntegrity] = useState(100);
    const [note, setNote] = useState(null);
    const [order, setOrder] = useState(() => shuffle(3));
    const [showEnd, setShowEnd] = useState(false);
    const [boot, setBoot] = useState(0); // paso del arranque; al pasar del último, la unidad despierta
    const [load, setLoad] = useState(0); // % descargado, 'ready' o 'failed'
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    const bootList = useRef(null);
    const later = (run, ms) => timers.current.push(setTimeout(run, ms));
    const bed = useRef(null);
    const field = useRef(null);
    const finished = index >= steps.length;
    const awake = boot >= PHASES.length;
    const step = steps[Math.min(index, steps.length - 1)];
    // En pantallas bajas el arranque queda al final del plano: se saca a la vista
    useEffect(() => {
        if (finished) bootList.current.scrollIntoView({ block: 'nearest' });
    }, [finished]);
    const broken = integrity <= 0;
    const seconds = useStopwatch(load === 'ready' && !tour.open && !awake && !broken);

    const hurt = (amount, text) => {
        setIntegrity((v) => Math.max(0, v - amount));
        setNote(text);
        play('error');
        play('zap', { volume: 0.5 });
        bed.current.sparks('#ff4a2a');
        if (integrity - amount <= 0) {
            play('powerdown');
            stopSoon();
        }
    };
    const stopSoon = () => later(() => setShowEnd(true), 900);

    const take = (option) => {
        setHeld(option);
        setNote(null);
        play('servo', { volume: 0.8 });
        play('clamp', { volume: 0.4 });
    };
    // La pieza ha llegado al hueco
    const placed = useCallback(() => {
        if (held === null) return;
        if (held === 0) {
            setLocks(0);
            play('clamp', { volume: 0.9 });
            return;
        }
        bed.current.eject();
        setHeld(null);
        hurt(DAMAGE.part, `${x.wrong} ${step.why[language]}`);
        if (language === 'es') say('wrong');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [held, step, x, language, integrity]);

    const hit = () => {
        const next = locks + 1;
        bed.current.sparks();
        play(next % 2 ? 'wrench' : 'drill', { volume: 0.55 });
        setNote(null);
        if (next < step.locks) return setLocks(next);
        setLocks(null);
        setHeld(null);
        setOrder(shuffle(3));
        setIndex(index + 1);
        later(() => play('confirm', { volume: 0.7 }), 250);
        if (steps[index + 1]?.stage !== step.stage) {
            play('sonar', { volume: 0.6 });
            if (language === 'es') later(() => say('installed'), 500);
        }
    };
    const fault = () => {
        setIntegrity(afterFault);
        play('error');
        play('zap', { volume: 0.5 });
        bed.current.sparks('#ff4a2a');
    };
    // Tras el encendido: apagón, un ojo, el otro, y la unidad se levanta 
    const advance = () => {
        setBoot(boot + 1);
        if (boot + 1 < PHASES.length) return;
        play('powerdown');
        later(() => play('zap', { volume: 0.7 }), IGNITION.first * 1000);
        later(() => play('boom'), IGNITION.second * 1000);
        later(() => language === 'es' && say(model.id === 'tx' ? 'online' : 'online-t800'), IGNITION.second * 1000 + 700);
        later(() => play('powerup'), IGNITION.stand * 1000);
        later(() => setShowEnd(true), IGNITION.stand * 1000 + 6500);
    };

    return (
        <main className={s.workshop} data-busy={held !== null || locks !== null || undefined}>
            <div ref={field} data-tour="bed" className={s.field} aria-hidden="true" />
            <div className={s.bed}>
                <Bed ref={bed} field={field} model={model} steps={steps} index={index} held={held} onPlace={placed} finished={finished} awake={awake} label={x.bed} onLoad={setLoad} />
            </div>
            {load === 'ready' ? null : (
                <div className={s.loading}>
                    {load === 'failed' ? (
                        <>
                            <Alert>{x.failed}</Alert>
                            <Btn onClick={onAgain}>{x.reload}</Btn>
                        </>
                    ) : (
                        <Meter label={x.loading} value={load} text={load ? `${load}%` : '…'} />
                    )}
                </div>
            )}
            <Panel title={`${x.plan} ${model.name}`} data-tour="plan" className={s.plan}>
                <Meter label={x.integrity} value={integrity} hot={integrity < 45} />
                <p className={s.time}>
                    <span>{x.time}</span> <strong>{clock(seconds)}</strong>
                </p>
                <ol className={s.stages}>
                    {STAGES.map((stage) => (
                        <li key={stage.id} data-on={!finished && step.stage === stage.id ? '' : undefined}>
                            <h3>{stage.name[language]}</h3>
                            <ul>
                                {steps.map((item, i) =>
                                    item.stage === stage.id ? (
                                        <li key={item.id} data-state={i < index ? 'done' : i === index ? 'now' : 'todo'}>
                                            {item.name[language]}
                                        </li>
                                    ) : null
                                )}
                            </ul>
                        </li>
                    ))}
                    <li ref={bootList} data-on={finished && !awake ? '' : undefined}>
                        <h3>{x.boot}</h3>
                        <ul>
                            {PHASES.map((phase, i) => (
                                <li key={phase.id} data-state={!finished || i > boot ? 'todo' : i === boot ? 'now' : 'done'}>
                                    {phase.name[language]}
                                </li>
                            ))}
                        </ul>
                    </li>
                </ol>
                <Btn size="small" onClick={tour.show}>
                    {TUTORIAL[language].open}
                </Btn>
                <Btn size="small" onClick={onLeave}>
                    <span className={s.long}>{x.other}</span>
                    <span className={s.short}>{x.leave}</span>
                </Btn>
            </Panel>
            {finished || broken ? null : (
                <Panel title={x.tray} data-tour="tray" className={s.tray}>
                    <Kicker>{x.step(index + 1, steps.length)}</Kicker>
                    <h2>{step.name[language]}</h2>
                    <p>{step.need[language]}</p>
                    <div className={s.options}>
                        {order.map((option) => (
                            <Btn key={option} wide aria-pressed={held === option} disabled={load !== 'ready' || locks !== null} onClick={() => take(option)}>
                                {step.options[option][language]}
                            </Btn>
                        ))}
                    </div>
                    {note ? <Alert>{note}</Alert> : null}
                </Panel>
            )}
            {finished && !awake ? <Boot model={model} at={boot} bed={bed} language={language} onFault={fault} onNext={advance} /> : null}
            {held !== null && locks === null && !broken ? (
                <div className={s.dock}>
                    <p>{x.drag}</p>
                    <Btn tone="primary" onClick={() => bed.current.place()}>
                        {x.place}
                    </Btn>
                </div>
            ) : null}
            {locks !== null && !broken ? (
                <div className={s.dock}>
                    <Lock key={`${index}-${locks}`} speed={model.speed * (1 + index * 0.015)} total={step.locks} done={locks} x={x} onHit={hit} onMiss={() => hurt(DAMAGE.lock, x.missed)} />
                </div>
            ) : null}
            {tour.open ? <Tutorial id="assembly" onClose={tour.close} demos={{ lock: <Practice x={x} language={language} speed={model.speed} /> }} /> : null}
            {showEnd ? (
                <Ending
                    won={!broken}
                    title={broken ? x.lost : (model.ready?.[language] ?? x.won(model.name))}
                    actions={
                        <>
                            <Btn tone="primary" size="big" onClick={broken ? onAgain : onLeave}>
                                {broken ? x.retry : x.again}
                            </Btn>
                            {broken ? <Btn onClick={onLeave}>{x.other}</Btn> : <Share game="assembly" result={{ id: model.id, name: model.name, seconds, integrity, grade: grade(integrity) }} />}
                        </>
                    }>
                    <p>{broken ? x.lostText : x.wonText(grade(integrity), integrity, clock(seconds))}</p>
                </Ending>
            ) : null}
        </main>
    );
}

export default function AssemblyPage() {
    const allowed = useGuard();
    const { language } = useLanguage();
    const [game, setGame] = useState(null); // { entry, run }
    const [denied, setDenied] = useState(null); // unidad sin planos que se ha intentado montar
    const [owned, setOwned] = useState(null); // unidades con piezas importadas; null mientras se consulta
    const x = TEXT[language] ?? TEXT.es;
    useEffect(() => {
        let alive = true;
        Promise.all(MODELS.map((model) => hasOwnParts(model.id))).then((found) => alive && setOwned(Object.fromEntries(MODELS.map((model, i) => [model.id, found[i]]))));
        return () => {
            alive = false;
        };
    }, []);
    if (!allowed) return null;

    const locked = (model) => Boolean(model.own && owned && !owned[model.id]);
    const choose = (entry) => {
        if (!locked(entry.model)) return setGame({ entry, run: 0 });
        setDenied(entry.model.id);
        play('error', { volume: 0.7 });
        if (language === 'es') say('denied');
    };

    return (
        <div className={s.shell}>
            <Hud alert={2} playing={game !== null} />
            {game ? (
                <Workshop key={game.run} first={game.run === 0} entry={game.entry} x={x} language={language} onLeave={() => setGame(null)} onAgain={() => setGame({ ...game, run: game.run + 1 })} />
            ) : (
                <main className={s.lobby}>
                    <div>
                        <h1>{x.title}</h1>
                        <p>{x.intro}</p>
                    </div>
                    <ul>
                        {CATALOG[owned?.t800 ? 'full' : 'stock'].map((entry) => (
                            <li key={entry.model.id} data-soon={locked(entry.model) || undefined}>
                                <h2>{entry.model.name}</h2>
                                <p>{entry.model.about[language]}</p>
                                <Btn tone={entry.model.id === 't800' ? 'primary' : undefined} disabled={!owned} onClick={() => choose(entry)}>
                                    {locked(entry.model) ? x.soon : `${x.choose} ${entry.model.name}`}
                                </Btn>
                                {denied === entry.model.id ? <Alert>{x.soonText(entry.model.name.replace('-', '-\u2060'))}</Alert> : null}
                            </li>
                        ))}
                    </ul>
                </main>
            )}
        </div>
    );
}
