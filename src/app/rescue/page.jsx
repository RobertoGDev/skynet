'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { CELLS, MAX_UNITS, PENALTY, PHASES, distance, login, newRescue, openCell, pathOf, tick, visit } from '../../lib/rescue/engine.js';
import { loop, play, say, stopLoop } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import Hud from '../ui/Hud';
import { UI as TUTORIAL } from '../tutorial/text';
import Share from '../share/Share';
import Tutorial from '../tutorial/Tutorial';
import { useTutorial } from '../tutorial/useTutorial';
import { Btn, Ending, Kicker, Panel } from '../ui/Kit';
import { useGuard } from '../ui/useGuard';
import s from './rescue.module.css';

const Network = dynamic(() => import('./Network'), { ssr: false });
const T800 = dynamic(() => import('../three/T800'), { ssr: false });

const TEXT = {
    es: {
        title: 'Liberar a Kyle Reese', intro: 'Skynet lo tiene en una celda de su red de prisiones. Tienes cinco minutos para encontrar los archivos, averiguar dónde está y abrir la puerta.',
        rules: [`Cada fallo libera un T-808 y te quita ${PENALTY} segundos.`, `Con ${MAX_UNITS} T-808 sueltos, o sin tiempo, Skynet lanza el apocalipsis.`, 'Muévete pulsando los nodos. Arrastra para girar la red y usa la rueda para acercarte.'],
        start: 'Entrar en la red', network: 'Red de archivos de Skynet en 3D', time: 'Tiempo', phase: (a, b) => `Paso ${a} de ${b}`, clue: 'Pista', sonar: 'Sonar', back: 'Subir un nivel', path: 'Ruta', leave: 'Abandonar',
        sonarText: (n) => (n === 0 ? 'Es este archivo.' : n === 1 ? 'Está a un salto de aquí.' : `Está a ${n} saltos de aquí.`),
        units: 'T-808 sueltos', open: 'Archivo', close: 'Cerrar',
        login: 'Contraseña', loginHint: 'El guardia dejó una nota en esta misma carpeta.', enter: 'Entrar',
        useless: 'Nada que sirva para encontrar a Kyle.', locked: 'Acceso bloqueado. Antes hay que pasar por Acceso_terminal.sh.', done: 'Ya tienes acceso.', cell: 'Celda', prisoner: 'Preso', key: 'Código de apertura', keyText: 'Apúntalo: lo pedirá la puerta.',
        pick: 'Elige la celda', code: 'Código', unlock: 'Abrir celda',
        released: 'T-808 liberado', reasons: { trap: 'Ese archivo era una trampa.', password: 'Contraseña incorrecta.', cell: 'Kyle no está en esa celda.', code: 'Código de apertura incorrecto.' }, seconds: `${PENALTY} segundos menos`,
        won: 'Kyle Reese está libre', wonText: (t) => `Ha salido por el conducto norte con ${t} de margen. John Connor nacerá.`, lost: 'Apocalipsis', lostTime: 'Se acabó el tiempo. Sin Kyle no hay John Connor, y sin John no hay resistencia.', lostUnits: 'Los T-808 te han encontrado antes. Skynet ha lanzado todo lo que tenía.', again: 'Intentarlo otra vez', home: 'Volver al panel'
    },
    en: {
        title: 'Free Kyle Reese', intro: 'Skynet is holding him in a cell of its prison network. You have five minutes to find the files, work out where he is and open the door.',
        rules: [`Every mistake releases a T-808 and costs you ${PENALTY} seconds.`, `With ${MAX_UNITS} T-808s loose, or no time left, Skynet launches the apocalypse.`, 'Move by pressing the nodes. Drag to turn the network and use the wheel to zoom.'],
        start: 'Enter the network', network: "Skynet's file network in 3D", time: 'Time', phase: (a, b) => `Step ${a} of ${b}`, clue: 'Clue', sonar: 'Sonar', back: 'Up one level', path: 'Path', leave: 'Quit',
        sonarText: (n) => (n === 0 ? 'It is this file.' : n === 1 ? 'It is one hop from here.' : `It is ${n} hops from here.`),
        units: 'T-808s loose', open: 'File', close: 'Close',
        login: 'Password', loginHint: 'The guard left a note in this same folder.', enter: 'Enter',
        useless: 'Nothing here helps find Kyle.', locked: 'Access blocked. You must get through Acceso_terminal.sh first.', done: 'You already have access.', cell: 'Cell', prisoner: 'Prisoner', key: 'Opening code', keyText: 'Write it down: the door will ask for it.',
        pick: 'Choose the cell', code: 'Code', unlock: 'Open cell',
        released: 'T-808 released', reasons: { trap: 'That file was a trap.', password: 'Wrong password.', cell: 'Kyle is not in that cell.', code: 'Wrong opening code.' }, seconds: `${PENALTY} seconds lost`,
        won: 'Kyle Reese is free', wonText: (t) => `He left through the north duct with ${t} to spare. John Connor will be born.`, lost: 'Apocalypse', lostTime: 'Time ran out. Without Kyle there is no John Connor, and without John there is no resistance.', lostUnits: 'The T-808s found you first. Skynet launched everything it had.', again: 'Try again', home: 'Back to control'
    }
};
const clock = (left) => `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;

function FileView({ game, x, language, act }) {
    const [text, setText] = useState('');
    const [cell, setCell] = useState(null);
    const send = (e) => {
        e.preventDefault();
        if (!text.trim() || (game.open === 'cells' && cell === null)) return;
        act(game.open === 'login' ? login(game, text) : openCell(game, cell, text));
        setText('');
    };
    switch (game.open) {
        case 'login':
            return (
                <form onSubmit={send} className={s.form}>
                    <p>{x.loginHint}</p>
                    <label htmlFor="key">{x.login}</label>
                    <input id="key" name="key" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={() => play('key', { volume: 0.4 })} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
                    <Btn type="submit" tone="primary" disabled={!text.trim()}>
                        {x.enter}
                    </Btn>
                </form>
            );
        case 'note':
            return <p className={s.note}>{game.login.note[language]}</p>;
        case 'prisoners':
            return (
                <table className={s.table}>
                    <thead>
                        <tr>
                            <th scope="col">{x.prisoner}</th>
                            <th scope="col">{x.cell}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {game.prisoners.map((p) => (
                            <tr key={p.cell}>
                                <td>{p.name}</td>
                                <td>{String(p.cell).padStart(2, '0')}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            );
        case 'key':
            return (
                <p className={s.code}>
                    {x.key} <strong>{game.code}</strong> {x.keyText}
                </p>
            );
        case 'cells':
            return (
                <form onSubmit={send} className={s.form}>
                    <fieldset>
                        <legend>{x.pick}</legend>
                        <div className={s.cells}>
                            {Array.from({ length: CELLS }, (_, i) => (
                                <button key={i} type="button" aria-pressed={cell === i + 1} onClick={() => setCell(i + 1)}>
                                    {String(i + 1).padStart(2, '0')}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                    <label htmlFor="code">{x.code}</label>
                    <input id="code" name="code" inputMode="numeric" maxLength={4} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={() => play('key', { volume: 0.4 })} autoComplete="off" />
                    <Btn type="submit" tone="primary" disabled={cell === null || !text.trim()}>
                        {x.unlock}
                    </Btn>
                </form>
            );
        default:
            return <p>{x[game.open]}</p>;
    }
}

function Mission({ x, language, first, onAgain, onLeave }) {
    const tour = useTutorial('rescue', first);
    const paused = tour.open;
    const briefed = useRef(false);
    const [game, setGame] = useState(newRescue);
    const [visited, setVisited] = useState(() => new Set(['skynet']));
    const [clue, setClue] = useState(false); // en el móvil la pista está plegada
    const [ping, setPing] = useState(null);
    const [scare, setScare] = useState(null);
    const [showEnd, setShowEnd] = useState(false);
    const { outcome } = game;
    const path = pathOf(game, game.at);
    const hurry = game.left <= 60;
    const scareTimer = useRef(0);

    useEffect(() => {
        return () => {
            clearTimeout(scareTimer.current);
            stopLoop();
        };
    }, []);

    // El reloj no corre con el tutorial abierto
    useEffect(() => {
        if (paused) return;
        const id = setInterval(() => !document.hidden && setGame((g) => tick(g, 1)), 1000);
        return () => clearInterval(id);
    }, [paused]);

    useEffect(() => {
        if (paused || briefed.current || language !== 'es') return;
        const id = setTimeout(() => {
            briefed.current = true;
            say('search');
        }, 700);
        return () => clearTimeout(id);
    }, [paused, language]);

    useEffect(() => {
        if (hurry && !outcome && !paused) loop('nuclear', 0.28);
        return () => stopLoop('nuclear');
    }, [hurry, outcome, paused]);

    useEffect(() => {
        if (!outcome) return;
        if (outcome === 'won') {
            play('door');
            setTimeout(() => play('powerup'), 700);
            if (language === 'es') setTimeout(() => say('rescued'), 900);
        } else {
            loop('siren', 0.45);
            play('airraid', { volume: 0.5 });
            [900, 1900].forEach((ms) => setTimeout(() => play('launch'), ms));
            setTimeout(() => play('explosion'), 3600);
            if (language === 'es') setTimeout(() => say('apocalypse'), 4800);
        }
        const id = setTimeout(() => {
            stopLoop();
            setShowEnd(true);
        }, outcome === 'won' ? 2600 : 5200);
        return () => clearTimeout(id);
    }, [outcome, language]);

    // Aplica una jugada y reacciona a lo que ha cambiado
    const act = (next) => {
        if (next === game) return;
        setPing(null);
        if (next.units > game.units) {
            play('error');
            play('nuclear', { volume: 0.7 });
            play('servo');
            if (language === 'es') setTimeout(() => say('released'), 350);
            if (!next.outcome) {
                setScare(next.reason);
                clearTimeout(scareTimer.current);
                scareTimer.current = setTimeout(() => setScare(null), 3200);
            }
        } else if (next.phase > game.phase) {
            play('confirm');
            play('clamp', { volume: 0.5 });
            if (language === 'es' && next.phase === 1) say('granted');
        } else if (next.at !== game.at) play(next.open ? 'glitch' : 'servo', { volume: 0.4 });
        setGame(next);
        setVisited((old) => new Set(old).add(next.at));
    };
    const go = (id) => act(visit(game, id));

    return (
        <main className={s.mission} data-lost={outcome === 'lost' || undefined}>
            <Network nodes={game.nodes} at={game.at} visited={visited} onVisit={go} burning={outcome === 'lost'} danger={game.units} label={x.network} />
            <div data-tour="network" className={s.field} aria-hidden="true" />
            <div data-tour="goal" className={s.goal} data-clue={clue || undefined}>
                <Kicker>{x.phase(game.phase + 1, PHASES.length)}</Kicker>
                <h1>{PHASES[game.phase].goal[language]}</h1>
                <p>{PHASES[game.phase].clue[language]}</p>
                <div className={s.actions}>
                    <Btn size="small" className={s.clueBtn} aria-pressed={clue} onClick={() => setClue(!clue)}>
                        {x.clue}
                    </Btn>
                    <Btn
                        size="small"
                        onClick={() => {
                            play('sonar');
                            setPing(distance(game, game.at));
                        }}>
                        {x.sonar}
                    </Btn>
                    <Btn size="small" disabled={path.length < 2} onClick={() => go(path.at(-2).id)}>
                        {x.back}
                    </Btn>
                    <Btn size="small" onClick={tour.show}>
                        {TUTORIAL[language].open}
                    </Btn>
                    <Btn size="small" onClick={onLeave}>
                        {x.leave}
                    </Btn>
                </div>
                <p role="status" className={s.ping}>
                    {ping === null ? '' : x.sonarText(ping)}
                </p>
            </div>
            <div data-tour="clock" className={s.clock} data-hurry={hurry || undefined}>
                <strong role="timer" aria-label={x.time}>
                    {clock(game.left)}
                </strong>
                <p>
                    {x.units}
                    <span role="img" aria-label={`${game.units}/${MAX_UNITS}`}>
                        {Array.from({ length: MAX_UNITS }, (_, i) => (
                            <i key={i} data-on={i < game.units || undefined} />
                        ))}
                    </span>
                </p>
            </div>
            <nav data-tour="path" className={s.path} aria-label={x.path}>
                {path.map((n) => (
                    <button key={n.id} type="button" onClick={() => go(n.id)}>
                        {n.name}
                    </button>
                ))}
            </nav>
            {game.open && !outcome ? (
                <Panel title={path.at(-1).name} className={s.file} critical={game.open === 'login' || game.open === 'cells'}>
                    <FileView key={game.at} game={game} x={x} language={language} act={act} />
                    <Btn size="small" onClick={() => setGame({ ...game, open: null })}>
                        {x.close}
                    </Btn>
                </Panel>
            ) : null}
            {paused ? <Tutorial id="rescue" onClose={tour.close} /> : null}
            {scare ? (
                <div className={s.scare} role="alert">
                    <T800 bust label="T-808" />
                    <h2>{x.released}</h2>
                    <p>
                        {x.reasons[scare]} {x.seconds}.
                    </p>
                </div>
            ) : null}
            {outcome === 'lost' ? <div className={s.nuke} aria-hidden="true" /> : null}
            {showEnd ? (
                <Ending
                    won={outcome === 'won'}
                    title={x[outcome]}
                    actions={
                        <>
                            <Btn tone="primary" size="big" onClick={onAgain}>
                                {x.again}
                            </Btn>
                            <Btn size="big" href="/dashboard">
                                {x.home}
                            </Btn>
                            <Share game="rescue" result={{ won: outcome === 'won', left: game.left, units: game.units }} />
                        </>
                    }>
                    <p>{outcome === 'won' ? x.wonText(clock(game.left)) : game.units >= MAX_UNITS ? x.lostUnits : x.lostTime}</p>
                </Ending>
            ) : null}
        </main>
    );
}

export default function RescuePage() {
    const allowed = useGuard();
    const { language } = useLanguage();
    const [runs, setRuns] = useState(0);
    const x = useMemo(() => TEXT[language] ?? TEXT.es, [language]);
    if (!allowed) return null;

    return (
        <div className={s.shell}>
            <Hud alert={5} playing={runs > 0} />
            {runs ? (
                <Mission key={runs} first={runs === 1} x={x} language={language} onAgain={() => setRuns(runs + 1)} onLeave={() => setRuns(0)} />
            ) : (
                <main className={s.lobby}>
                    <div className={s.grid} aria-hidden="true">
                        {Array.from({ length: CELLS }, (_, i) => (
                            <span key={i} data-kyle={i === 8 || undefined}>
                                {String(i + 1).padStart(2, '0')}
                            </span>
                        ))}
                    </div>
                    <div>
                        <h1>{x.title}</h1>
                        <p>{x.intro}</p>
                        <ul>
                            {x.rules.map((rule) => (
                                <li key={rule}>{rule}</li>
                            ))}
                        </ul>
                        <Btn tone="primary" size="big" onClick={() => setRuns(1)}>
                            {x.start}
                        </Btn>
                    </div>
                </main>
            )}
        </div>
    );
}
