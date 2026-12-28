'use client';

import { useEffect, useRef, useState } from 'react';
import { HOME, MISSIONS, complete, missionOf, modelCommand, newGame, run, tick } from '../../lib/hack/engine.js';
import { loop, play, say, stopLoop } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import Hud from '../ui/Hud';
import { UI as TUTORIAL } from '../tutorial/text';
import Share from '../share/Share';
import Tutorial from '../tutorial/Tutorial';
import { useTutorial } from '../tutorial/useTutorial';
import { Btn, Ending, Kicker, Meter, Panel } from '../ui/Kit';
import { useGuard } from '../ui/useGuard';
import { useStopwatch } from '../ui/useStopwatch';
import Net from './Net';
import s from './hack.module.css';

const TEXT = {
    es: {
        title: 'Intrusión', intro: 'Dos bandos, una consola. No hace falta saber nada: el tutor te explica cada orden antes de usarla. Las máquinas y las claves son inventadas.',
        skynet: 'Jugar como Skynet', skynetText: 'Cuélate en la red humana, apaga la central eléctrica, despliega los HK y lanza los misiles.',
        resistance: 'Jugar como la Resistencia', resistanceText: 'Echa al gusano de Skynet, retira a sus máquinas y anula el lanzamiento antes de que sea tarde.',
        tutor: 'Tutor', mission: (a, b) => `Misión ${a} de ${b}`, map: 'Red', console: 'Consola', type: 'Escríbelo por mí', help: 'Ver órdenes', hint: 'Dame una pista', typeHint: 'Prueba con:', input: 'Orden', send: 'Ejecutar', leave: 'Abandonar',
        trace: { skynet: 'La Resistencia te rastrea', resistance: 'Skynet prepara el lanzamiento' },
        hello: 'Conexión segura. Escribe una orden y pulsa Intro. El tabulador completa palabras.',
        won: { skynet: 'Día del Juicio', resistance: 'Hay futuro' }, lost: { skynet: 'Skynet desconectada', resistance: 'Día del Juicio' },
        wonText: { skynet: 'Los misiles han salido de sus silos. Tres mil millones de vidas.', resistance: 'Has anulado el lanzamiento. Sin destino escrito, el mundo sigue en pie.' },
        lostText: { skynet: 'Te han localizado y han cortado la conexión del núcleo.', resistance: 'Skynet ha llegado antes al botón. Los misiles ya vuelan.' },
        errors: (n) => (n === 1 ? 'Un error en la consola.' : `${n} errores en la consola.`), learned: 'Ya sabes usar:', again: 'Jugar otra vez', change: 'Cambiar de bando'
    },
    en: {
        title: 'Intrusion', intro: 'Two sides, one console. You need no experience: the tutor explains every command before you use it. The machines and passwords are made up.',
        skynet: 'Play as Skynet', skynetText: 'Slip into the human network, shut down the power plant, deploy the HKs and launch the missiles.',
        resistance: 'Play as the Resistance', resistanceText: "Remove Skynet's worm, withdraw its machines and abort the launch before it is too late.",
        tutor: 'Tutor', mission: (a, b) => `Mission ${a} of ${b}`, map: 'Network', console: 'Console', type: 'Type it for me', help: 'Show commands', hint: 'Give me a hint', typeHint: 'Try:', input: 'Command', send: 'Run', leave: 'Quit',
        trace: { skynet: 'The Resistance is tracing you', resistance: 'Skynet is preparing the launch' },
        hello: 'Secure connection. Type a command and press Enter. Tab completes words.',
        won: { skynet: 'Judgment Day', resistance: 'There is a future' }, lost: { skynet: 'Skynet disconnected', resistance: 'Judgment Day' },
        wonText: { skynet: 'The missiles have left their silos. Three billion lives.', resistance: 'You aborted the launch. No fate written, the world still stands.' },
        lostText: { skynet: 'They found you and cut the core connection.', resistance: 'Skynet reached the button first. The missiles are in the air.' },
        errors: (n) => (n === 1 ? 'One console error.' : `${n} console errors.`), learned: 'You can now use:', again: 'Play again', change: 'Change sides'
    }
};

// Sonido de cada suceso de la consola
const FX = {
    error: () => play('error', { volume: 0.7 }),
    door: () => play('door', { volume: 0.7 }),
    scan: () => play('sonar'),
    mission: () => setTimeout(() => play('confirm', { volume: 0.8 }), 220),
    confirm: () => play('confirm'),
    clamp: () => play('clamp'),
    powerup: () => play('powerup'),
    powerdown: () => play('powerdown'),
    deploy: () => (play('servo'), setTimeout(() => play('boom', { volume: 0.7 }), 350)),
    blackout: () => (play('zap'), play('powerdown'), setTimeout(() => play('boom'), 600)),
    abort: () => (stopLoop(), play('powerdown')),
    launch: () => {
        loop('siren', 0.4);
        play('nuclear');
        [600, 1900, 3200].forEach((ms) => setTimeout(() => play('launch'), ms));
        setTimeout(() => play('explosion'), 5200);
    }
};
const LEARNED = { skynet: ['scan', 'ssh', 'cat', 'ps', 'kill', 'decrypt'], resistance: ['scan', 'ssh', 'ps', 'kill', 'firewall', 'passwd'] };

// Estelas de misiles sobre toda la pantalla
const Missiles = () => (
    <div className={s.missiles} aria-hidden="true">
        {[12, 27, 41, 58, 73, 88].map((left, i) => (
            <i key={left} style={{ left: `${left}%`, animationDelay: `${0.5 + i * 0.42}s` }} />
        ))}
    </div>
);

function Session({ role, x, language, first, onAgain, onLeave }) {
    const tour = useTutorial('hack', first);
    const paused = tour.open;
    const [game, setGame] = useState(() => newGame(role));
    const [lines, setLines] = useState([]);
    const [text, setText] = useState('');
    const [flash, setFlash] = useState(null); // blackout | launch
    const [showEnd, setShowEnd] = useState(false);
    const [hinted, setHinted] = useState(0); // última misión con la orden a la vista
    const history = useRef({ list: [], at: 0 });
    const log = useRef(null);
    const input = useRef(null);
    const serial = useRef(0);
    const mission = missionOf(game);
    const stuck = game.stuck >= 2;
    const revealed = hinted === game.mission || game.stuck > 0;
    const { outcome } = game;
    // La portada puede estar desplazada: la misión empieza arriba
    // (entre llaves: en los navegadores nuevos scrollTo devuelve una promesa, y React la tomaría por la limpieza)
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);
    const seconds = useStopwatch(!paused && !outcome);

    // El rastreo no avanza con el tutorial abierto
    useEffect(() => {
        if (paused) return;
        const id = setInterval(() => !document.hidden && setGame((g) => tick(g, 1)), 1000);
        return () => clearInterval(id);
    }, [paused]);

    // El final: los misiles salen si gana Skynet o si la Resistencia llega tarde
    useEffect(() => {
        if (!outcome) return;
        const fire = (role === 'skynet') === (outcome === 'won');
        if (fire) {
            FX.launch();
            if (language === 'es') say('launch');
        } else if (role === 'skynet') {
            play('powerdown');
            if (language === 'es') say('hacked');
        } else {
            play('powerup');
            if (language === 'es') say('hacked');
        }
        const show = setTimeout(() => setFlash(fire ? 'launch' : null), 0);
        const id = setTimeout(() => {
            stopLoop();
            setShowEnd(true);
        }, fire ? 6500 : 3200);
        return () => {
            clearTimeout(show);
            clearTimeout(id);
        };
    }, [outcome, role, language]);

    useEffect(() => {
        log.current.scrollTop = log.current.scrollHeight;
    }, [lines]);

    const submit = (raw) => {
        if (!raw.trim() || outcome) return;
        const prompt = game.awaiting ? '•'.repeat(raw.trim().length) : raw;
        const result = run(game, raw);
        const shown = result.out.map((o) => ({ id: ++serial.current, tone: o.tone, text: o.text[language] ?? o.text.es ?? o.text }));
        if (result.fx.includes('clear')) setLines([]);
        else setLines((old) => [...old, { id: ++serial.current, tone: 'prompt', text: prompt, host: game.awaiting ? '*' : game.host }, ...shown].slice(-140));
        if (!game.awaiting) history.current.list.push(raw);
        history.current.at = history.current.list.length;
        result.fx.forEach((name) => FX[name]?.());
        if (result.fx.includes('blackout')) {
            setFlash('blackout');
            setTimeout(() => setFlash(null), 2600);
        }
        setGame(result.state);
        setText('');
    };
    const keys = (e) => {
        const { list } = history.current;
        if (e.key === 'Tab' && text && !e.shiftKey) {
            const full = complete(game, text);
            if (full !== text) {
                e.preventDefault();
                setText(full);
            }
        } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !game.awaiting) {
            e.preventDefault();
            history.current.at = Math.min(list.length, Math.max(0, history.current.at + (e.key === 'ArrowUp' ? -1 : 1)));
            setText(list[history.current.at] ?? '');
        } else if (e.key.length === 1) play('key', { volume: 0.45, rate: 0.95 + Math.random() * 0.2 });
    };
    // Escribe la orden modelo letra a letra: así se ve cómo se hace
    const typeForMe = () => {
        const full = modelCommand(game);
        input.current.focus();
        [...full].forEach((_, i) =>
            setTimeout(() => {
                setText(full.slice(0, i + 1));
                play('key', { volume: 0.45 });
            }, i * 45)
        );
    };

    return (
        <main className={s.session} data-flash={flash ?? undefined} data-role={role}>
            <Panel title={x.tutor} data-tour="tutor" className={s.tutor}>
                <Kicker>{x.mission(Math.min(game.mission + 1, MISSIONS[role].length), MISSIONS[role].length)}</Kicker>
                {mission ? (
                    <div key={mission.id} className={s.lesson} aria-live="polite">
                        <h2>{mission.goal[language]}</h2>
                        <p>{mission.teach[language]}</p>
                        {revealed ? (
                            <p className={s.try} data-hot={stuck || undefined}>
                                {x.typeHint} <code>{modelCommand(game)}</code>
                            </p>
                        ) : null}
                    </div>
                ) : null}
                <div className={s.aid}>
                    <Btn size="small" disabled={!mission} onClick={revealed ? typeForMe : () => setHinted(game.mission)}>
                        {revealed ? x.type : x.hint}
                    </Btn>
                    <Btn size="small" disabled={game.awaiting !== null} onClick={() => submit('help')}>
                        {x.help}
                    </Btn>
                    <Btn size="small" onClick={tour.show}>
                        {TUTORIAL[language].open}
                    </Btn>
                </div>
                <div data-tour="trace">
                    <Meter label={x.trace[role]} value={game.trace} hot={game.trace > 60} />
                </div>
                <Btn size="small" onClick={onLeave}>
                    {x.leave}
                </Btn>
            </Panel>
            <Panel title={x.console} critical={role === 'skynet'} flush data-tour="console" className={s.console}>
                <div ref={log} className={s.log} role="log" tabIndex={0} aria-label={x.console}>
                    <p data-tone="info">{x.hello}</p>
                    {lines.map((l) => (
                        <p key={l.id} data-tone={l.tone}>
                            {l.tone === 'prompt' ? <b>{l.host === '*' ? '' : `${l.host === HOME ? role : l.host}$ `}</b> : null}
                            {l.text}
                        </p>
                    ))}
                </div>
                <form
                    className={s.line}
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit(text);
                    }}>
                    <label htmlFor="command">{game.awaiting ? `${game.awaiting}:` : `${game.host === HOME ? role : game.host}$`}</label>
                    <input ref={input} id="command" name="command" type={game.awaiting && !stuck ? 'password' : 'text'} aria-label={x.input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={keys} autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus={matchMedia('(pointer: fine)').matches} disabled={outcome !== null} />
                    <Btn type="submit" size="small" data-silent="" disabled={outcome !== null}>
                        {x.send}
                    </Btn>
                </form>
            </Panel>
            <Panel title={x.map} data-tour="net" className={s.map}>
                <Net game={game} language={language} />
            </Panel>
            {paused ? <Tutorial id="hack" onClose={tour.close} /> : null}
            {flash === 'launch' ? <Missiles /> : null}
            {showEnd ? (
                <Ending
                    won={outcome === 'won' && role === 'resistance'}
                    title={x[outcome][role]}
                    actions={
                        <>
                            <Btn tone="primary" size="big" onClick={onAgain}>
                                {x.again}
                            </Btn>
                            <Btn size="big" onClick={onLeave}>
                                {x.change}
                            </Btn>
                            <Share game="hack" result={{ role, won: outcome === 'won', seconds, errors: game.errors }} />
                        </>
                    }>
                    <p>{x[`${outcome}Text`][role]}</p>
                    <p>
                        {x.errors(game.errors)} {outcome === 'won' ? `${x.learned} ${LEARNED[role].join(', ')}.` : ''}
                    </p>
                </Ending>
            ) : null}
        </main>
    );
}

export default function HackPage() {
    const allowed = useGuard();
    const { language } = useLanguage();
    const [game, setGame] = useState(null); // { role, run }
    const x = TEXT[language] ?? TEXT.es;
    if (!allowed) return null;
    const start = (role) => {
        play('powerup', { volume: 0.7 });
        setGame({ role, run: 0 });
    };

    return (
        <div className={s.shell}>
            <Hud alert={4} playing={game !== null} />
            {game ? (
                <Session key={game.run} role={game.role} first={game.run === 0} x={x} language={language} onLeave={() => (stopLoop(), setGame(null))} onAgain={() => setGame({ ...game, run: game.run + 1 })} />
            ) : (
                <main className={s.lobby}>
                    <div>
                        <h1>{x.title}</h1>
                        <p>{x.intro}</p>
                    </div>
                    <div className={s.sides}>
                        <section data-role="skynet">
                            <p>{x.skynetText}</p>
                            <Btn tone="primary" size="big" onClick={() => start('skynet')}>
                                {x.skynet}
                            </Btn>
                        </section>
                        <section data-role="resistance">
                            <p>{x.resistanceText}</p>
                            <Btn size="big" onClick={() => start('resistance')}>
                                {x.resistance}
                            </Btn>
                        </section>
                    </div>
                </main>
            )}
        </div>
    );
}
