'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { duck, isAwake, loop, play, say, startRaid, stopLoop, stopRaid, unlock } from '../audio/engine';
import { useAudio } from '../context/AudioContext';
import { useLanguage } from '../context/LanguageContext';
import { Btn } from '../ui/Kit';
import Logo from '../ui/Logo';
import s from './terminal.module.css';

const TEXT = {
    es: { title: 'Consola de arranque', skip: 'Saltar', start: 'Iniciar secuencia', count: 'Autonomía total', ready: 'Skynet está en línea', enter: 'Entrar en el sistema', failed: 'La secuencia de arranque no responde.' },
    en: { title: 'Startup console', skip: 'Skip', start: 'Start sequence', count: 'Full autonomy', ready: 'Skynet is online', enter: 'Enter the system', failed: 'The startup sequence is not responding.' }
};
const MARK = /\[\[(\w+):(\w+)\]\]/g;
const LOUD = { siren: 0.35, airraid: 0.4, nuclear: 0.55, explosion: 0.9, confirm: 0.4, tick: 0.5 };

// Al volver de Google o recargar, el navegador calla la web hasta el primer gesto: se pide
// aquí para que la secuencia no empiece muda. Con el sonido apagado no hace falta.
export default function TerminalOutput({ onDone }) {
    const { language } = useLanguage();
    const { isPlaying } = useAudio();
    const [started, setStarted] = useState(() => !isPlaying || isAwake());
    const x = TEXT[language] ?? TEXT.es;
    if (started) return <Sequence onDone={onDone} />;

    const start = () => Promise.race([unlock(), new Promise((done) => setTimeout(done, 500))]).then(() => setStarted(true));
    return (
        <main className={s.screen}>
            <div className={s.enter}>
                <Logo className={s.mark} />
                <h1>{x.title}</h1>
                <Btn tone="primary" size="big" onClick={start} autoFocus>
                    {x.start}
                </Btn>
            </div>
        </main>
    );
}

function Sequence({ onDone }) {
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    const [output, setOutput] = useState('');
    const [count, setCount] = useState(null);
    const [alarm, setAlarm] = useState(false);
    const [shake, setShake] = useState({ hits: 0, force: 1 });
    const [finished, setFinished] = useState(false);
    const [failed, setFailed] = useState(false);
    const log = useRef(null);
    const lastKey = useRef(0);

    // Lo que el script pide a la escena: sonidos, voces, alarmas y cuenta atrás
    const perform = useCallback(
        (kind, value) => {
            if (kind === 'fx') {
                play(value, { volume: LOUD[value] ?? 0.8 });
                if (value === 'explosion' || value === 'boom') setShake((last) => ({ hits: last.hits + 1, force: 1 }));
            }
            if (kind === 'say' && language === 'es') say(value);
            if (kind === 'alarm') {
                setAlarm(value === 'on');
                duck(value === 'on');
                if (value === 'on') loop('siren', 0.3);
                else stopLoop('siren');
            }
            if (kind === 'count') {
                setCount(value === 'end' ? null : Number(value));
                // La alarma nuclear no calla hasta entrar en la interfaz
                loop('nuclear', value === 'end' ? 0.32 : 0.5);
                if (value === 'end') {
                    startRaid((near) => near > 0.35 && setShake((last) => ({ hits: last.hits + 1, force: near * 0.8 })));
                } else {
                    play('tick', { volume: 0.9, rate: Number(value) <= 3 ? 1.5 : 1 });
                    play('boom', { volume: Number(value) <= 3 ? 0.7 : 0.3 });
                }
            }
        },
        [language]
    );

    useEffect(() => {
        const request = new AbortController();
        (async () => {
            const response = await fetch('/api/terminal/execute', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ script: 'skynet_system.sh', language }),
                signal: request.signal
            });
            if (!response.ok) throw new Error(`Terminal: ${response.status}`);
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let text = '';
            let pending = '';
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                pending += decoder.decode(value, { stream: true });
                // Una marca o etiqueta puede llegar partida en dos: se guarda para el siguiente trozo
                const open = Math.max(pending.lastIndexOf('[['), pending.lastIndexOf('<'));
                const cut = open >= 0 && !/\]\]|>/.test(pending.slice(open)) ? open : pending.length;
                const chunk = pending.slice(0, cut);
                pending = pending.slice(cut);
                const visible = chunk.replace(MARK, (_, kind, name) => {
                    perform(kind, name);
                    return '';
                });
                if (!visible) continue;
                text += visible;
                setOutput(text);
                // Un golpe de tecla por carácter que se posa en pantalla
                if (/\S/.test(visible.replace(/<[^>]*>/g, '')) && performance.now() - lastKey.current > 28) {
                    lastKey.current = performance.now();
                    play('key', { volume: 0.35, rate: 0.9 + Math.random() * 0.35 });
                }
            }
            setFinished(true);
        })().catch((error) => {
            if (error.name === 'AbortError') return;
            console.error(error);
            setFailed(true);
            setFinished(true);
        });
        return () => {
            request.abort();
            stopLoop(undefined, 0.6);
            stopRaid();
            duck(false);
        };
    }, [language, perform]);

    useEffect(() => {
        log.current.scrollTop = log.current.scrollHeight;
    }, [output]);

    // Alterna la animación sin remontar la consola
    useEffect(() => {
        if (!shake.hits) return;
        const node = log.current;
        const to = (px, py) => ({ transform: `translate(${px * shake.force}px,${py * shake.force}px)` });
        const run = matchMedia('(prefers-reduced-motion: reduce)').matches
            ? null
            : node.animate([{ transform: 'none' }, to(-3, 2), to(3, -2), to(-1, -1), { transform: 'none' }], { duration: 140 });
        return () => run?.cancel();
    }, [shake]);

    return (
        <main className={s.screen} data-alarm={alarm || undefined}>
            <div className={s.head}>
                <h1>
                    <Logo className={s.logo} />
                    {x.title}
                </h1>
                {finished ? null : (
                    <Btn size="small" onClick={onDone}>
                        {x.skip}
                    </Btn>
                )}
            </div>
            <div ref={log} className={s.log} tabIndex={0} role="log" aria-live="off" aria-label={x.title}>
                {/* El servidor escapa el HTML antes de añadir los colores */}
                <span dangerouslySetInnerHTML={{ __html: output }} />
                <span className={s.cursor} aria-hidden="true" />
            </div>
            {count === null ? null : (
                <div className={s.count} role="timer" aria-label={`${x.count}: ${count}`}>
                    <strong key={count}>{count}</strong>
                    <p>{x.count}</p>
                </div>
            )}
            {finished ? (
                <div className={s.enter}>
                    <Logo className={s.mark} />
                    <h2>{failed ? x.failed : x.ready}</h2>
                    <Btn tone="primary" size="big" onClick={onDone} autoFocus>
                        {x.enter}
                    </Btn>
                </div>
            ) : null}
        </main>
    );
}
