// Efectos sintetizados con Web Audio: no necesitan archivos.
let context;

function tone(at, { type = 'square', from, to = from, length, gain = 0.08 }) {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(amp).connect(context.destination);
    osc.start(at);
    osc.stop(at + length);
}

function burst(at, length, gain, cutoff) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(context.destination);
    source.start(at);
}

const SOUNDS = {
    order: (t) => tone(t, { from: 880, to: 1320, length: 0.07, gain: 0.04 }),
    scan: (t) => [0, 0.12, 0.24].forEach((d) => tone(t + d, { type: 'sine', from: 1200 + d * 2000, length: 0.1 })),
    servo: (t) => tone(t, { type: 'sawtooth', from: 140, to: 320, length: 0.28, gain: 0.05 }),
    combat: (t) => {
        [0, 0.09, 0.2].forEach((d) => tone(t + d, { type: 'sawtooth', from: 1800, to: 160, length: 0.16, gain: 0.05 }));
        burst(t + 0.15, 0.7, 0.35, 900);
    },
    alarm: (t) => [0, 0.3, 0.6].forEach((d) => tone(t + d, { from: 620, to: 410, length: 0.26, gain: 0.05 })),
    // El compás metálico de la saga: 3+3+2+3+2
    victory: (t) => [0, 0.45, 0.9, 1.2, 1.65].forEach((d) => {
        burst(t + d, 0.35, 0.4, 500);
        tone(t + d, { type: 'triangle', from: 98, length: 0.4, gain: 0.16 });
    }),
    defeat: (t) => tone(t, { type: 'sawtooth', from: 220, to: 28, length: 1.8, gain: 0.12 })
};

export function playSfx(name) {
    if (typeof window === 'undefined' || !SOUNDS[name]) return;
    try {
        context ??= new AudioContext();
        if (context.state === 'suspended') context.resume();
        SOUNDS[name](context.currentTime + 0.01);
    } catch {
        // Sin Web Audio el juego sigue en silencio
    }
}
