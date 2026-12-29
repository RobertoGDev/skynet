// Motor de sonido único: efectos, voces grabadas y ambiente, con volumen por canal.
// Los navegadores solo dejan sonar tras un gesto: unlock() se llama en el primero.
let ctx, master, fx, scene, voice, bed, beat, meter;
let enabled = true;
let wantAmbience = false;
let ambience = null;
let wantIntro = false;
let intro = null;
const taps = new Set();
const cache = new Map();
const loops = new Map();

function boot() {
    if (ctx) return true;
    try {
        ctx = new AudioContext();
    } catch {
        return false;
    }
    const bus = (gain, to) => {
        const node = ctx.createGain();
        node.gain.value = gain;
        node.connect(to);
        return node;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    master = bus(enabled ? 1 : 0, limiter);
    fx = bus(0.7, master);
    scene = bus(1, fx); // alarmas y bombas: bajan cuando habla Skynet
    voice = bus(1, master);
    meter = ctx.createAnalyser(); // lo leen las líneas de modulación del chat
    meter.fftSize = 256;
    meter.smoothingTimeConstant = 0.55;
    voice.connect(meter);
    bed = bus(0, master);
    beat = bus(0, master);
    return true;
}

function sample(url) {
    if (!cache.has(url)) {
        const task = fetch(url)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))))
            .then((data) => ctx.decodeAudioData(data));
        task.catch(() => cache.delete(url));
        cache.set(url, task);
    }
    return cache.get(url);
}

async function start(url, { to = fx, volume = 1, rate = 1, loop = false, turn = null } = {}) {
    const buffer = await sample(url);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    // Vuelta exacta dentro de la grabación: el relleno del MP3 queda fuera
    if (turn) [source.loopStart, source.loopEnd] = turn;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(to);
    source.start(0, turn?.[0] ?? 0);
    return { source, gain };
}

export function unlock() {
    if (!boot()) return Promise.resolve();
    const awake = ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve();
    mixBeds();
    return awake;
}
// true cuando el navegador ya deja sonar: hubo un gesto desde que cargó la página
export const isAwake = () => ctx?.state === 'running';

const ready = () => typeof window !== 'undefined' && enabled && ctx?.state === 'running';

export function play(name, options) {
    if (ready()) start(`/audio/sfx/${name}.mp3`, options).catch(() => {});
}

// Locución grabada; el ambiente baja mientras habla. Solo suena una a la vez.
// La promesa se cumple cuando termina o la corta otra.
let speaking = null;
let line = 0;
export async function say(name) {
    if (!ready()) return;
    const mine = ++line;
    try {
        speaking?.stop();
        const { source } = await start(`/audio/voice/${name}.mp3`, { to: voice, volume: 1.1 });
        if (mine !== line) return source.stop();
        speaking = source;
        duck(true);
        hush(true);
        await new Promise((done) => {
            source.onended = done;
        });
        if (speaking !== source) return;
        speaking = null;
        duck(false);
        hush(false);
    } catch {
        // Sin la grabación, la escena sigue
    }
}

// Volumen de la voz por bandas (0-255). Devuelve false si no hay audio
export function readVoice(bands) {
    if (!meter) return false;
    meter.getByteFrequencyData(bands);
    return true;
}
// Reproduce una locución generada. Avisa al terminar o al cortarla con hushVoice()
export async function speak(url) {
    if (!ready()) return false;
    const mine = ++line;
    speaking?.stop();
    const { source } = await start(url, { to: voice, volume: 1.1 });
    cache.delete(url); // cada respuesta es única: no se guarda
    if (mine !== line) {
        source.stop();
        return false;
    }
    speaking = source;
    duck(true);
    return new Promise((done) => {
        source.onended = () => {
            const whole = speaking === source;
            if (whole) {
                speaking = null;
                duck(false);
            }
            done(whole);
        };
    });
}
export function hushVoice() {
    line++;
    const source = speaking;
    speaking = null;
    source?.stop();
    duck(false);
    if (ctx) hush(false);
}

const hush = (on) => scene.gain.setTargetAtTime(on ? 0.4 : 1, ctx.currentTime, on ? 0.12 : 0.5);

export function duck(on) {
    if (!ctx) return;
    if (wantIntro) beat.gain.setTargetAtTime(on ? BEAT * 0.35 : BEAT, ctx.currentTime, 0.25);
    else if (wantAmbience) bed.gain.setTargetAtTime(on ? 0.12 : BED, ctx.currentTime, 0.25);
}

// Alarmas y motores: suenan en bucle hasta que se paran. Repetir la llamada solo cambia el volumen
export async function loop(name, volume = 0.5) {
    if (!ready()) return;
    if (loops.has(name)) {
        loops.get(name)?.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.4);
        return;
    }
    loops.set(name, null);
    try {
        const node = await start(`/audio/sfx/${name}.mp3`, { to: scene, volume, loop: true });
        if (loops.has(name)) loops.set(name, node);
        else node.source.stop();
    } catch {
        loops.delete(name);
    }
}
export function stopLoop(name, fade = 0.2) {
    const names = name ? [name] : [...loops.keys()];
    names.forEach((key) => {
        const node = loops.get(key);
        loops.delete(key);
        if (!node) return;
        node.gain.gain.setTargetAtTime(0, ctx.currentTime, fade);
        node.source.stop(ctx.currentTime + fade * 5);
    });
}

// Bombardeo continuo: cada bomba sortea toma, distancia, posición y pausa. Lejos suena
// grave y tenue; cerca, nítida y a veces precedida del silbido. onHit recibe la fuerza (0-1).
const BOMBS = ['bomb1', 'bomb2', 'bomb3', 'explosion'];
let raid = null;
export function startRaid(onHit) {
    if (raid) return;
    const mine = (raid = { out: null, timers: new Set() });
    const after = (ms, run) => {
        const id = setTimeout(() => {
            mine.timers.delete(id);
            run();
        }, ms);
        mine.timers.add(id);
    };
    let last = '';
    const drop = (near = Math.random() ** 1.7) => {
        after(500 + Math.random() * 2100, drop);
        if (!ready() || document.hidden) return;
        if (!mine.out) {
            mine.out = ctx.createGain();
            mine.out.connect(scene);
        }
        const air = ctx.createBiquadFilter();
        const pan = ctx.createStereoPanner();
        air.type = 'lowpass';
        air.frequency.value = 350 * 2 ** (near * 5);
        pan.pan.value = (Math.random() * 2 - 1) * 0.8;
        air.connect(pan).connect(mine.out);
        const rest = BOMBS.filter((name) => name !== last);
        last = rest[Math.floor(Math.random() * rest.length)];
        const take = last;
        const hit = () => {
            start(`/audio/sfx/${take}.mp3`, { to: air, volume: 0.3 + near * 0.75, rate: 0.75 + Math.random() * 0.4 }).catch(() => {});
            onHit?.(near);
        };
        if (near > 0.45 && Math.random() < 0.6) {
            start('/audio/sfx/whistle.mp3', { to: pan, volume: 0.1 + near * 0.12, rate: 0.7 + Math.random() * 0.3 }).catch(() => {});
            after(1500, hit);
        } else hit();
    };
    drop(0.9);
}
export function stopRaid(fade = 0.6) {
    if (!raid) return;
    const { out, timers } = raid;
    raid = null;
    timers.forEach(clearTimeout);
    if (!out) return;
    out.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(() => out.disconnect(), fade * 6000);
}

function startAmbience() {
    if (ambience) return;
    ambience = Promise.all([
        start('/audio/sfx/ambience.mp3', { to: bed, volume: 0.8, loop: true }),
        start('/audio/loopTerminator.mp3', { to: bed, volume: 0.32, loop: true })
    ])
        .catch(() => {
            ambience = null;
        });
}
// Batería de la intro: 24 negras a 170 pulsos, con 0,2 s de margen (scripts/preparar-intro.py)
const TURN = [0.2, 0.2 + (24 * 60) / 170];
function startIntro() {
    if (intro) return;
    const mine = (intro = { node: null });
    start('/audio/sfx/drums.mp3', { to: beat, loop: true, turn: TURN })
        .then((node) => {
            if (intro === mine) mine.node = node;
            else node.source.stop();
        })
        .catch(() => {
            if (intro === mine) intro = null;
        });
}
// La batería suena hasta el panel; el ambiente espera a que termine
const BED = 0.42;
const BEAT = 0.5;
function mixBeds() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const talking = speaking !== null;
    if (wantIntro) startIntro();
    else if (intro) {
        intro.node?.source.stop(now + 2);
        intro = null;
    }
    beat.gain.setTargetAtTime(wantIntro ? (talking ? BEAT * 0.35 : BEAT) : 0, now, wantIntro ? 0.05 : 0.35);
    const on = wantAmbience && !wantIntro;
    if (on) startAmbience();
    bed.gain.setTargetAtTime(on ? (talking ? 0.12 : BED) : 0, now, on ? 1.6 : 0.4);
}
export function setIntro(on) {
    if (wantIntro === on) return;
    wantIntro = on;
    mixBeds();
}
// Fondo en bajito, a partir del acceso al sistema
export function setAmbience(on) {
    if (wantAmbience === on) return;
    wantAmbience = on;
    mixBeds();
}

export function setEnabled(on) {
    enabled = on;
    if (!ctx) return;
    [master, ...taps].forEach((node) => node.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.08));
}

// Copia de los efectos y la voz para grabarlos en un vídeo. La música de fondo se queda fuera:
// las redes podrían reconocerla y silenciar la publicación
// `mic`: micrófono opcional. Va aparte del volumen de la web, así que se graba aunque el sonido esté quitado
export function tapSound(mic) {
    if (!boot()) return null;
    const out = ctx.createMediaStreamDestination(), limiter = ctx.createDynamicsCompressor(), gain = ctx.createGain();
    gain.gain.value = enabled ? 1 : 0;
    fx.connect(gain);
    voice.connect(gain);
    gain.connect(limiter).connect(out);
    const person = mic ? ctx.createMediaStreamSource(mic) : null;
    person?.connect(limiter); // nunca a los altavoces: se acoplaría
    taps.add(gain);
    return {
        stream: out.stream,
        close() {
            taps.delete(gain);
            fx.disconnect(gain);
            voice.disconnect(gain);
            person?.disconnect();
            limiter.disconnect();
        }
    };
}

// Ruido blanco de un segundo, para los chasquidos y las interferencias
let dust = null;
function grain(at, time, volume, pitch, sharp) {
    if (!dust) {
        dust = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = dust.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = dust;
    Object.assign(filter, { type: 'bandpass' });
    filter.frequency.value = pitch;
    filter.Q.value = sharp;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + time);
    source.connect(filter).connect(gain).connect(fx);
    source.start(at, Math.random() * 0.5, time + 0.01);
}
// Tecleo muy rápido, como un teletipo, durante `ms`
export function keys(ms, volume = 0.3) {
    if (!ready()) return;
    for (let t = 0; t < Math.min(ms, 2500); t += 32 + Math.random() * 14) grain(ctx.currentTime + t / 1000, 0.016, volume * (0.7 + Math.random() * 0.5), 2300 + Math.random() * 1500, 2.5);
}
// Chisporroteo de una interferencia
export function hiss(ms, volume = 0.12) {
    if (ready()) grain(ctx.currentTime, ms / 1000, volume, 1700, 0.6);
}

// Pitido electrónico sintetizado: de `from` a `to` Hz. Para lecturas y avisos de la visión
export function tone(from, { to = from, time = 0.07, volume = 0.12, type = 'square', delay = 0 } = {}) {
    if (!ready()) return;
    const node = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + delay;
    node.type = type;
    node.frequency.setValueAtTime(from, at);
    node.frequency.exponentialRampToValueAtTime(to, at + time);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + time);
    node.connect(gain).connect(fx);
    node.start(at);
    node.stop(at + time + 0.02);
}
