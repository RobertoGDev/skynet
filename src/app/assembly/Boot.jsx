'use client';

import { useEffect, useRef, useState } from 'react';
import { CHARGE, CODES, FAULT, ROUNDS, ordersOf, release, signal } from '../../lib/assembly/boot.js';
import { shuffle } from '../../lib/assembly/data.js';
import { play, tone } from '../audio/engine';
import { Alert, Btn, Kicker, Panel } from '../ui/Kit';
import s from './assembly.module.css';

const TEXT = {
    es: {
        title: 'Consola de arranque', phase: (n) => `Arranque, paso ${n} de 3`, log: 'Registro de la consola',
        plug: 'Conecta la consola', plugText: 'La unidad está completa, pero su CPU sigue apagada. Conecta el cable a la sien.', plugIn: 'Conectar a la CPU',
        link: 'Despierta la CPU', listen: 'Mira la señal que emite la CPU…', repeat: (a, b) => `Repítela en el mismo orden: ${a} de ${b}`, again: 'Ver otra vez', key: (c) => `Código ${c}`,
        wrongCode: 'Señal rechazada. Mírala de nuevo.', wrongOrder: 'Orden rechazada.',
        power: 'Da corriente', powerText: 'Mantén pulsado y suelta dentro de la zona clara. Si te pasas, se sobrecarga.', hold: 'Mantener pulsado', low: 'Le falta corriente. Aguanta un poco más.', over: 'Sobrecarga en la CPU.',
        lines: { idle: 'cpu: sin respuesta', port: 'puerto craneal: conectado', half: 'cpu: actividad neuronal al 50 %', awake: 'cpu: en línea, esperando órdenes', ready: 'órdenes grabadas, ópticas a la espera', fault: `error: integridad −${FAULT} %` }
    },
    en: {
        title: 'Boot console', phase: (n) => `Boot, step ${n} of 3`, log: 'Console log',
        plug: 'Connect the console', plugText: 'The unit is complete, but its CPU is still off. Plug the cable into its temple.', plugIn: 'Connect to the CPU',
        link: 'Wake the CPU', listen: 'Watch the signal the CPU sends…', repeat: (a, b) => `Repeat it in the same order: ${a} of ${b}`, again: 'Watch again', key: (c) => `Code ${c}`,
        wrongCode: 'Signal rejected. Watch it again.', wrongOrder: 'Order rejected.',
        power: 'Feed the current', powerText: 'Press and hold, then release inside the bright zone. Go past it and it overloads.', hold: 'Press and hold', low: 'Not enough current. Hold a little longer.', over: 'CPU overload.',
        lines: { idle: 'cpu: no response', port: 'cranial port: connected', half: 'cpu: neural activity at 50%', awake: 'cpu: online, awaiting orders', ready: 'orders written, optics on standby', fault: `error: integrity −${FAULT}%` }
    }
};
const PITCH = [330, 440, 587, 784];

// La CPU emite una serie de códigos y hay que devolvérsela en el mismo orden
function Signal({ codes, speed, x, bed, onFail, onDone }) {
    const [lit, setLit] = useState(null);
    const [playing, setPlaying] = useState(true);
    const [count, setCount] = useState(0);
    const [take, setTake] = useState(0); // cada vez que se vuelve a emitir la señal

    useEffect(() => {
        const beat = 760 / Math.sqrt(speed);
        const timers = codes.flatMap((code, i) => [
            setTimeout(() => {
                setLit(code);
                tone(PITCH[code], { time: 0.28, volume: 0.14, type: 'triangle' });
                bed.current?.pulse();
            }, 700 + i * beat),
            setTimeout(() => setLit(null), 700 + (i + 0.62) * beat)
        ]);
        timers.push(setTimeout(() => setPlaying(false), 700 + codes.length * beat));
        return () => timers.forEach(clearTimeout);
    }, [codes, speed, take, bed]);

    const replay = () => {
        setCount(0);
        setLit(null);
        setPlaying(true);
        setTake(take + 1);
    };
    const press = (code) => {
        if (playing) return;
        if (code !== codes[count]) {
            onFail(x.wrongCode);
            return replay();
        }
        tone(PITCH[code], { time: 0.2, volume: 0.14, type: 'triangle' });
        bed.current?.pulse();
        if (count + 1 === codes.length) return onDone();
        setCount(count + 1);
    };
    return (
        <>
            <p>{playing ? x.listen : x.repeat(count + 1, codes.length)}</p>
            <div className={s.pad}>
                {CODES.map((name, code) => (
                    <button key={name} type="button" aria-label={x.key(name)} aria-disabled={playing} data-lit={lit === code || undefined} onClick={() => press(code)}>
                        {name}
                    </button>
                ))}
            </div>
            <span className={s.unseen} role="status">
                {lit === null ? '' : CODES[lit]}
            </span>
            <Btn size="small" disabled={playing} onClick={replay}>
                {x.again}
            </Btn>
        </>
    );
}

// Mantener pulsado sube la corriente; los ojos de la unidad la siguen
function Power({ x, onCharge, onFail, onLow, onDone }) {
    const [on, setOn] = useState(false);
    const level = useRef(0);
    const bar = useRef(null);
    const holding = useRef(false);
    const act = useRef(null);

    const stop = (cancel) => {
        if (!holding.current) return;
        holding.current = false;
        setOn(false);
        const result = cancel ? 'low' : release(level.current);
        if (result === 'good') return onDone();
        if (result === 'over') onFail(x.over);
        else if (!cancel) onLow(x.low);
    };
    useEffect(() => {
        act.current = { stop, onCharge };
    });
    useEffect(() => {
        let raf = 0, last = performance.now(), beep = 0;
        const run = (now) => {
            raf = requestAnimationFrame(run);
            const dt = Math.min((now - last) / 1000, 0.1);
            last = now;
            const before = level.current;
            level.current = Math.min(1, Math.max(0, before + (holding.current ? dt / CHARGE.seconds : -dt * 1.6)));
            if (level.current === before && !holding.current) return;
            bar.current.style.transform = `scaleX(${level.current})`;
            act.current.onCharge(level.current);
            beep += dt;
            if (holding.current && beep > 0.13) {
                beep = 0;
                tone(90 + level.current * 520, { time: 0.12, volume: 0.09, type: 'sawtooth' });
            }
            if (level.current >= 1) act.current.stop();
        };
        raf = requestAnimationFrame(run);
        return () => cancelAnimationFrame(raf);
    }, []);

    const begin = () => {
        if (holding.current) return;
        holding.current = true;
        setOn(true);
    };
    const isKey = (e) => e.key === ' ' || e.key === 'Enter';
    return (
        <>
            <p>{x.powerText}</p>
            <div className={s.charge} style={{ '--low': `${CHARGE.low * 100}%`, '--high': `${CHARGE.high * 100}%` }} aria-hidden="true">
                <b ref={bar} />
            </div>
            <Btn
                tone="primary" size="big" wide autoFocus className={s.hold} aria-pressed={on} data-silent=""
                onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    begin();
                }}
                onPointerUp={() => stop()}
                onPointerCancel={() => stop(true)}
                onBlur={() => stop(true)}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                    if (!isKey(e)) return;
                    e.preventDefault();
                    if (!e.repeat) begin();
                }}
                onKeyUp={(e) => {
                    if (!isKey(e)) return;
                    e.preventDefault();
                    stop();
                }}
                // Sin ratón ni teclas (lectores de pantalla): un toque empieza y otro suelta
                onClick={(e) => e.detail === 0 && (holding.current ? stop() : begin())}>
                {x.hold}
            </Btn>
        </>
    );
}

// `at`: paso de PHASES. `bed` mueve la escena: cable, pulsos de datos y brillo de los ojos
export default function Boot({ model, at, bed, language, onFault, onNext }) {
    const x = TEXT[language] ?? TEXT.es;
    const [orders] = useState(() => ordersOf(model.id).map((order) => ({ ...order, show: shuffle(order.options.length) })));
    const [rounds] = useState(() => ROUNDS[model.id].map((n) => signal(n)));
    const [plugged, setPlugged] = useState(false);
    const [round, setRound] = useState(0);
    const [order, setOrder] = useState(0);
    const [note, setNote] = useState(null);
    const [log, setLog] = useState(() => [`skynet@cyberdyne:~$ boot ${model.name}`, x.lines.idle]);
    const heading = useRef(null);
    const paper = useRef(null);
    const write = (...lines) => setLog((old) => [...old, ...lines]);
    const now = orders[Math.min(order, orders.length - 1)];

    useEffect(() => {
        paper.current.scrollTop = paper.current.scrollHeight;
    }, [log]);
    // El foco sigue al paso para no perderse al cambiar los botones
    const spot = `${plugged} ${at} ${order}`;
    const first = useRef(spot);
    useEffect(() => {
        if (first.current === spot || at === 2) return;
        first.current = spot;
        heading.current.focus({ preventScroll: true });
    }, [spot, at]);

    const fail = (text) => {
        setNote(text);
        write(x.lines.fault);
        onFault();
    };
    const plug = () => {
        setPlugged(true);
        bed.current.plug();
        play('clamp', { volume: 0.9 });
        write(x.lines.port);
    };
    const linked = () => {
        setNote(null);
        play('confirm', { volume: 0.6 });
        const last = round + 1 === rounds.length;
        write(last ? x.lines.awake : x.lines.half);
        if (last) onNext();
        else setRound(round + 1);
    };
    const command = (option) => {
        if (option !== 0) return fail(`${x.wrongOrder} ${now.why[language]}`);
        setNote(null);
        bed.current?.pulse();
        play('key', { volume: 0.8 });
        play('confirm', { volume: 0.5 });
        const last = order + 1 === orders.length;
        write(`set ${now.id} = "${now.options[0][language]}"`, ...(last ? [x.lines.ready] : []));
        if (last) onNext();
        else setOrder(order + 1);
    };

    const title = !plugged ? x.plug : [x.link, now.name[language], x.power][at];
    return (
        <Panel critical title={x.title} className={`${s.tray} ${s.boot}`}>
            <Kicker>{x.phase(at + 1)}</Kicker>
            <ol ref={paper} className={s.log} role="log" aria-label={x.log} tabIndex={0} translate="no">
                {log.map((line, i) => (
                    <li key={i}>{line}</li>
                ))}
            </ol>
            <h2 ref={heading} tabIndex={-1}>
                {title}
            </h2>
            {!plugged ? (
                <>
                    <p>{x.plugText}</p>
                    <Btn tone="primary" size="big" wide autoFocus data-silent="" onClick={plug}>
                        {x.plugIn}
                    </Btn>
                </>
            ) : at === 0 ? (
                <Signal key={round} codes={rounds[round]} speed={model.speed} x={x} bed={bed} onFail={fail} onDone={linked} />
            ) : at === 1 ? (
                <>
                    <p>{now.clue[language]}</p>
                    <div className={s.options}>
                        {now.show.map((option) => (
                            <Btn key={`${order}-${option}`} wide onClick={() => command(option)}>
                                {now.options[option][language]}
                            </Btn>
                        ))}
                    </div>
                </>
            ) : (
                <Power x={x} onCharge={(level) => bed.current?.charge(level)} onFail={fail} onLow={setNote} onDone={onNext} />
            )}
            {note ? <Alert>{note}</Alert> : null}
        </Panel>
    );
}
