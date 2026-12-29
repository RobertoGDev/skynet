'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SIGNS, THINGS, lineOf, voiceOf } from '../../lib/vision/catalog.js';
import { newThreat, step } from '../../lib/vision/threat.js';
import { HUMAN, levelsOf } from '../../lib/vision/trust.js';
import { duck, hiss, hushVoice, keys, loop, play, speak, stopLoop, tone, unlock } from '../audio/engine';
import { useAudio } from '../context/AudioContext';
import { useLanguage } from '../context/LanguageContext';
import { Alert, Btn, Kicker, Panel } from '../ui/Kit';
import Clip from './Clip';
import { createFilm, viewOf } from './film';
import { crc, createHud, sectors } from './hud';
import { canRecord, createRecorder, LIMIT } from './recorder';
import { TEXT } from './text';
import s from './vision.module.css';

const FAILS = { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', OverconstrainedError: 'missing', NotReadableError: 'busy', AbortError: 'busy' };
const GUIDE = Object.entries(SIGNS).filter(([, rule]) => rule.force !== 0);
const rank = (force) => (force > 0 ? 100 + force : -force);
const never = () => () => {};
const stop = (stream) => stream?.getTracks().forEach((track) => track.stop());

const askCamera = (facing) => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } });
// Sin eco: la voz del Terminator ya se graba aparte y por el micrófono saldría repetida
const askMic = () => navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true } });

// Voz de Skynet para los gestos importantes. Una frase a la vez; solo en español, como el resto
function createVoice(language) {
    let busy = false, next = 0, live = true;
    return {
        async tell(file, urgent) {
            if (!file || language !== 'es' || busy || (!urgent && performance.now() < next)) return;
            busy = true;
            try {
                if (live) await speak(`/audio/voice/${file}.mp3`);
            } catch {
                // Sin la grabación queda el texto en pantalla
            } finally {
                busy = false;
                next = performance.now() + 5000;
            }
        },
        close() {
            live = false;
            hushVoice();
        }
    };
}

function Guide({ x, language, onClose }) {
    const dialog = useRef(null);
    useEffect(() => dialog.current.showModal(), []);
    const list = (bad) => (
        <ul>
            {GUIDE.filter(([, rule]) => rule.force > 0 === bad).map(([id, rule]) => (
                <li key={id}>{(rule[language] ?? rule.es).name}</li>
            ))}
        </ul>
    );
    return (
        <dialog ref={dialog} className={s.guide} aria-label={x.guide} onClose={onClose}>
            <div className={s.bar}>
                <Btn size="small" onClick={() => dialog.current.close()}>
                    {x.close}
                </Btn>
            </div>
            <div className={s.sides}>
                <section>
                    <h2>{x.peace}</h2>
                    <p>{x.peaceNote}</p>
                    {list(false)}
                </section>
                <section data-bad>
                    <h2>{x.hostile}</h2>
                    <p>{x.hostileNote}</p>
                    {list(true)}
                </section>
            </div>
        </dialog>
    );
}

export default function Vision() {
    const { language } = useLanguage();
    const { isPlaying, toggleAudio } = useAudio();
    const x = TEXT[language] ?? TEXT.es;
    const [stream, setStream] = useState(null);
    const [facing, setFacing] = useState('user');
    const [phase, setPhase] = useState('idle'); // idle | camera | objects | faces | hands | live
    const [error, setError] = useState(null);
    const [many, setMany] = useState(false);
    const [guide, setGuide] = useState(false);
    const [spoken, setSpoken] = useState('');
    const [seconds, setSeconds] = useState(null); // tiempo grabado; null si no se graba
    const [clip, setClip] = useState(null);
    const [spoiled, setSpoiled] = useState(false);
    const [mic, setMic] = useState(true); // tu voz en el vídeo
    const [mute, setMute] = useState(false); // no se ha podido abrir el micrófono
    const [asking, setAsking] = useState(false);
    const [voiced, setVoiced] = useState(false); // esta grabación tiene el micrófono abierto
    const recordable = useSyncExternalStore(never, canRecord, () => false); // en el servidor no se sabe
    const root = useRef(null), video = useRef(null), film = useRef(null), hud = useRef(null);
    const tools = useRef(null), eyes = useRef(null), alive = useRef(true);
    const recorder = useRef(null), paused = useRef(false), ear = useRef(null);

    const open = useCallback(async (side) => {
        setError(null);
        setPhase((old) => (old === 'live' ? old : 'camera'));
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
            const fresh = await askCamera(side);
            if (!alive.current) return stop(fresh);
            setFacing(side);
            setStream(fresh);
            const cameras = await navigator.mediaDevices.enumerateDevices();
            setMany(cameras.filter((d) => d.kind === 'videoinput').length > 1);
        } catch (problem) {
            setPhase('idle');
            return setError(FAILS[problem.name] ?? 'busy');
        }
        if (eyes.current) return;
        try {
            const { openEyes } = await import('./eyes');
            const made = await openEyes((id) => alive.current && setPhase(id));
            if (!alive.current) return made.close();
            eyes.current = made;
            setPhase('live');
        } catch (problem) {
            console.error('Visión:', problem);
            setStream(null);
            setPhase('idle');
            setError('engine');
        }
    }, []);

    // Al salir de la página se apaga la cámara y se libera el motor
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            eyes.current?.close();
            eyes.current = null;
            recorder.current?.drop();
            recorder.current = null;
        };
    }, []);
    useEffect(() => () => stop(stream), [stream]);

    const recording = seconds !== null;
    useEffect(() => {
        if (!recording) return;
        const from = performance.now();
        const clock = setInterval(() => setSeconds((old) => (old === null ? null : Math.min(LIMIT, Math.floor((performance.now() - from) / 1000)))), 250);
        // En segundo plano no se dibuja nada: se guarda lo grabado hasta ahí
        const leave = () => document.hidden && recorder.current?.stop();
        document.addEventListener('visibilitychange', leave);
        return () => {
            clearInterval(clock);
            document.removeEventListener('visibilitychange', leave);
        };
    }, [recording]);
    // Mientras se ve el vídeo, Skynet se calla y deja de mirar
    useEffect(() => {
        if (!clip) return;
        paused.current = true;
        stopLoop('siren');
        hushVoice();
        duck(true);
        return () => {
            paused.current = false;
            duck(false);
        };
    }, [clip]);

    useEffect(() => {
        if (!stream) return;
        const source = video.current, picture = createFilm(film.current), screen = createHud(hud.current, language, x.hud), voice = createVoice(language);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const mirror = stream.getVideoTracks()[0].getSettings().facingMode !== 'environment' && facing === 'user';
        const tiny = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }), pen = tiny.getContext('2d', { willReadFrequently: true });
        let raf = 0, frame = -1, last = performance.now(), free = 0, sampled = 0, slip = 0, sum = '00000000', sums = [], frames = 0, rate = 0, beat = false, storm = performance.now() + 7000, calm = 0, dark = false, level = 'calm', notice = null, waiting = null, threat = newThreat(), lock = null, faces = 0, entering = false, shade = { low: 0, high: 1 }, goal = shade;
        let seen = { things: [], faces: [], hands: [], signs: [], body: null };
        source.srcObject = stream;
        source.play().catch(() => {});
        const lost = () => {
            recorder.current?.stop();
            setStream(null);
            setPhase('idle');
            setError('lost');
        };
        const [track] = stream.getVideoTracks();
        track.addEventListener('ended', lost);
        // Que la pantalla del móvil no se apague; si no se puede, no pasa nada
        const awake = () => document.hidden || navigator.wakeLock?.request('screen').then((held) => (lock = held), () => {});
        awake();
        document.addEventListener('visibilitychange', awake);

        const react = ({ id, count, force }, now) => {
            const text = lineOf(id, count, language), bad = force > 0, big = force >= 28;
            notice = { text, rank: rank(force), at: now, until: now + 5200, menu: big, pick: id === 'middle' || id === 'war' ? (count > 2 ? 5 : 4) : count % 5 };
            setSpoken(text);
            if (bad) {
                tone(880, { to: 220, time: 0.28, volume: 0.2, type: 'sawtooth' });
                play(big ? 'error' : 'clamp', { volume: 0.7 });
                slip = still ? 0 : big ? 1 : 0.5;
            } else {
                tone(660, { time: 0.09 });
                tone(990, { time: 0.14, delay: 0.1 });
            }
            voice.tell(voiceOf(id, count), big);
        };

        const draw = (now) => {
            raf = requestAnimationFrame(draw);
            if (paused.current) {
                last = now;
                level = 'calm'; // al volver, la alarma suena de nuevo si sigue enfadado
                return;
            }
            const box = hud.current, w = box.clientWidth, h = box.clientHeight;
            if (!w || source.readyState < 2 || !source.videoWidth) return;
            frames++;
            rate += (1000 / Math.max(1, now - last) - rate) * 0.05;
            const ms = Math.min(100, now - last), ratio = Math.min(devicePixelRatio, 2);
            last = now;
            if (box.width !== Math.round(w * ratio) || box.height !== Math.round(h * ratio)) {
                Object.assign(box, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
            }
            // Se mide aparte: al cambiar de cámara este lienzo es nuevo y el de los textos no.
            // En móviles con poca memoria, a menos resolución para no perder fluidez
            const sharp = (navigator.deviceMemory ?? 8) <= 4 ? 1 : ratio, fw = Math.round(w * sharp), fh = Math.round(h * sharp);
            if (film.current.width !== fw || film.current.height !== fh) Object.assign(film.current, { width: fw, height: fh });
            const view = viewOf(w, h, source.videoWidth, source.videoHeight);
            let fresh = false;
            // Se descansa en proporción a lo que tarda cada análisis, para que la imagen siga fluida
            if (eyes.current && source.currentTime !== frame && now >= free) {
                frame = source.currentTime;
                const from = performance.now();
                // Mientras falten partes por medir, un análisis de cada dos es del cuerpo
                beat = !beat;
                seen = eyes.current.look(source, now, entering && beat ? 'body' : null);
                fresh = true;
                free = performance.now() + (performance.now() - from) * 0.5;
            }
            if (now - sampled > 400) {
                sampled = now;
                pen.drawImage(source, 0, 0, 32, 24);
                const { data } = pen.getImageData(0, 0, 32, 24);
                sum = crc(data);
                sums = sectors(data, 32, 24);
                goal = levelsOf(data);
                let light = 0, top = 0;
                for (let i = 0; i < data.length; i += 4) {
                    light += data[i + 1];
                    top = Math.max(top, data[i + 1]);
                }
                dark = light / (data.length / 4) < 16 && top < 70;
                if (eyes.current) tone(1400 + Math.random() * 1500, { time: 0.02, volume: 0.02 });
            }
            if (eyes.current) {
                const main = seen.faces.reduce((a, f) => (!a || f.box.w > a.box.w ? f : a), null);
                const ids = [...seen.signs.map((sign) => sign.id), main?.sign, dark && 'covered', seen.things.some((t) => THINGS[t.label]?.kind === 'weapon' && t.score > 0.5) && 'weapon', seen.things.some((t) => t.label === 'dog' && t.score > HUMAN) && 'dog'].filter(Boolean);
                const result = step(threat, ids, now, ms);
                threat = result.state;
                if (result.level !== level) {
                    level = result.level;
                    if (level === 'terminate') loop('siren', 0.22);
                    else stopLoop('siren', 0.6);
                }
                // Si coinciden varios, manda el más hostil y, entre amables, el más marcado
                const [strongest] = result.events.toSorted((a, b) => rank(b.force) - rank(a.force));
                if (strongest && (!waiting || rank(strongest.force) >= rank(waiting.force))) waiting = { ...strongest, at: now };
                // Un gesto menor espera a que se lea la respuesta a uno importante, pero no se pierde
                if (waiting && (!notice || now - notice.at > 1800 || rank(waiting.force) >= notice.rank)) {
                    react(waiting, now);
                    waiting = null;
                }
                if (seen.faces.length > faces) {
                    tone(300, { to: 1500, time: 0.16, volume: 0.1, type: 'triangle' });
                    play('servo', { volume: 0.35, rate: 1.4 });
                }
                faces = seen.faces.length;
            }
            if (notice && now > notice.until) notice = null;
            slip = Math.max(0, slip - ms / 600);
            // La luz se adapta poco a poco, sin saltos
            const ease = 1 - Math.exp(-ms / 600);
            shade = { low: shade.low + (goal.low - shade.low) * ease, high: shade.high + (goal.high - shade.high) * ease };
            // De vez en cuando, una interferencia breve; nunca mientras se mide a alguien
            if (now > storm && entering) storm = now + 800;
            if (now > storm) {
                calm = now + 180 + Math.random() * 200;
                storm = now + 9000 + Math.random() * 11000;
                if (!still && eyes.current) hiss(calm - now);
            }
            const noise = !still && eyes.current && now < calm ? 1 : 0;
            const g = box.getContext('2d');
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
            picture?.draw(source, view, { mirror, time: still ? 0 : now / 1000, heat: threat.anger / 100, slip, noise, ...shade });
            const floor = tools.current.offsetHeight;
            const lens = { wide: source.videoWidth, high: source.videoHeight, low: shade.low, top: shade.high, rate, frames };
            const { named, began, blinking, pending, begun } = screen.draw({ view, mirror, now, seen, fresh, threat, level, notice, sum, sums, lens, noise, still, floor, live: Boolean(eyes.current) });
            recorder.current?.paint(film.current, box, floor, now);
            // Un análisis en medio del parpadeo lo dejaría a tirones: espera a que acabe
            if (blinking) free = now + 90;
            entering = pending;
            // Tecleo: fuerte con cada parte de la malla y suave cuando se escribe el registro
            if (began) keys(560, 0.5);
            else if (begun && !blinking) keys(begun, 0.16);
            if (named.length) {
                tone(1800, { time: 0.04, volume: 0.07 });
                tone(2400, { time: 0.05, volume: 0.07, delay: 0.06 });
            }
        };
        raf = requestAnimationFrame(draw);
        return () => {
            cancelAnimationFrame(raf);
            track.removeEventListener('ended', lost);
            document.removeEventListener('visibilitychange', awake);
            lock?.release().catch(() => {});
            voice.close();
            stopLoop('siren');
            picture?.close();
            source.srcObject = null;
        };
    }, [stream, facing, language, x]);

    const start = () => {
        unlock();
        play('powerup', { volume: 0.7 });
        open(facing);
    };
    const flip = () => {
        // Algunos móviles no abren una cámara hasta soltar la otra
        stop(stream);
        open(facing === 'user' ? 'environment' : 'user');
    };
    const full = () => (document.fullscreenElement ? document.exitFullscreen() : root.current.requestFullscreen()).catch(() => {});

    // El micrófono solo está abierto mientras se graba. Si no se puede abrir, se graba sin él
    const listen = async () => {
        try {
            return await askMic();
        } catch (problem) {
            console.error('Micrófono:', problem);
            if (!alive.current) return null;
            setMic(false);
            setMute(true);
            return null;
        }
    };
    const record = async () => {
        if (recorder.current) return recorder.current.stop();
        if (asking) return;
        setClip(null);
        setSpoiled(false);
        setMute(false);
        setAsking(true);
        const heard = mic ? await listen() : null;
        setAsking(false);
        if (!alive.current || !hud.current) return stop(heard);
        unlock(); // algunos móviles pausan el sonido al abrir el micrófono
        ear.current = heard;
        setVoiced(Boolean(heard));
        try {
            recorder.current = createRecorder(hud.current.clientWidth, hud.current.clientHeight, heard, (made) => {
                recorder.current = ear.current = null;
                setSeconds(null);
                setClip(made);
                setSpoiled(!made);
            });
            setSeconds(0);
        } catch (problem) {
            console.error('Grabación:', problem);
            stop(heard);
            ear.current = null;
            setSpoiled(true);
        }
    };
    // A media grabación lo silencia o lo recupera al momento
    const toggleMic = () => {
        ear.current?.getTracks().forEach((track) => (track.enabled = !mic));
        setMic(!mic);
        setMute(false);
    };
    const micButton = (
        <Btn size="small" disabled={asking || (recording && !voiced)} onClick={toggleMic}>
            {mic ? x.mic.on : x.mic.off}
        </Btn>
    );
    const sheets = (
        <>
            {guide ? <Guide x={x} language={language} onClose={() => setGuide(false)} /> : null}
            {clip ? <Clip x={x.clip} clip={clip} onAgain={stream ? record : null} onClose={() => setClip(null)} /> : null}
        </>
    );

    if (!stream) {
        const waiting = phase !== 'idle';
        return (
            <main className={s.gate}>
                <Panel title={x.secret} className={s.card}>
                    <h1>{x.title}</h1>
                    <p>{x.intro}</p>
                    <p className={s.privacy}>{x.privacy}</p>
                    {recordable ? (
                        <div className={s.mic}>
                            <p>{mic ? x.mic.note : x.mic.noteOff}</p>
                            {micButton}
                        </div>
                    ) : null}
                    <div className={s.error}>{error ? <Alert>{x.errors[error]}</Alert> : null}</div>
                    <p role="status" className={s.status}>
                        {waiting ? x.steps.camera : ''}
                    </p>
                    <div className={s.row}>
                        <Btn tone="primary" size="big" disabled={waiting} onClick={start}>
                            {error ? x.retry : x.start}
                        </Btn>
                        <Btn onClick={() => setGuide(true)}>{x.guide}</Btn>
                        {/* Carga completa: la política de conexiones de esta página no debe seguir en las demás */}
                        <a className={s.back} href="/dashboard">
                            {x.back}
                        </a>
                    </div>
                </Panel>
                {sheets}
            </main>
        );
    }
    return (
        <main ref={root} className={s.stage}>
            <h1 className={s.unseen}>{x.title}</h1>
            <video ref={video} className={s.source} playsInline muted aria-hidden="true" tabIndex={-1} />
            <canvas key={`film-${stream.id}`} ref={film} className={s.film} aria-hidden="true" />
            <canvas ref={hud} className={s.film} role="img" aria-label={x.screen} />
            <p className={s.unseen} role="status">
                {spoken}
            </p>
            {phase === 'live' ? null : (
                <div className={s.loading} role="status">
                    <Kicker>{x.steps[phase] ?? x.steps.camera}</Kicker>
                </div>
            )}
            <div ref={tools} className={s.tools}>
                {spoiled ? (
                    <div className={s.spoiled}>
                        <Alert>{x.clip.failed}</Alert>
                    </div>
                ) : null}
                {mute ? (
                    <div className={s.spoiled}>
                        <Alert>{x.mic.failed}</Alert>
                    </div>
                ) : null}
                {phase === 'live' && recordable ? (
                    <Btn size="small" tone={recording ? 'primary' : undefined} className={s.record} disabled={asking} onClick={record}>
                        {recording ? x.clip.halt : x.clip.record}
                        {recording ? <span aria-hidden="true"> {`0:${String(seconds).padStart(2, '0')}`}</span> : null}
                    </Btn>
                ) : null}
                {phase === 'live' && recordable ? micButton : null}
                <Btn size="small" onClick={() => setGuide(true)}>
                    {x.guide}
                </Btn>
                {many ? (
                    <Btn size="small" onClick={flip}>
                        {x.flip}
                    </Btn>
                ) : null}
                <Btn size="small" aria-pressed={isPlaying} onClick={toggleAudio}>
                    {isPlaying ? x.on : x.off}
                </Btn>
                {document.fullscreenEnabled ? (
                    <Btn size="small" className={s.wide} onClick={full}>
                        {x.full}
                    </Btn>
                ) : null}
                {/* Carga completa: la política de conexiones de esta página no debe seguir en las demás */}
                <Btn size="small" href="/dashboard" reload>
                    {x.exit}
                </Btn>
            </div>
            {sheets}
        </main>
    );
}
