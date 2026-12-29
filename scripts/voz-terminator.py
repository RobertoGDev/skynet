"""Graba las frases del Terminator: hombre de España (el otro hablante de Sharvard), muy grave, lento, seco y áspero.

Uso: node scripts/frases-vision.mjs > frases.json
     python scripts/voz-terminator.py ../tts-backend public/audio/voice frases.json
Es una voz sintética propia: no imita ni usa grabaciones de ningún actor.
"""
import json
import os
import sys

import numpy as np

service, out, lines = map(os.path.abspath, sys.argv[1:4])
sys.path.insert(0, service)
os.chdir(service)
import soundfile as sf  # noqa: E402
import tts_service as tts  # noqa: E402

RATE = tts.SAMPLE_RATE
MALE = 0
DEPTH = float(os.environ.get("TONO", 0.66))  # 1 = voz original; cuanto menor, más grave
SPEED = 0.93


def shape(x, gains):
    """Ecualiza por tramos: [(hercios, decibelios), ...]"""
    spectrum = np.fft.rfft(x)
    hertz = np.fft.rfftfreq(len(x), 1 / RATE)
    db = np.interp(np.log2(np.maximum(hertz, 20)), np.log2([f for f, _ in gains]), [d for _, d in gains])
    return np.fft.irfft(spectrum * 10 ** (db / 20), len(x))


def terminator(text, mood):
    anger = (min(5, max(1, mood)) - 1) / 4
    # Poca variación: entonación plana, sin emoción
    config = tts.SynthesisConfig(speaker_id=MALE, length_scale=DEPTH / SPEED, noise_scale=0.45, noise_w_scale=0.35)
    pause = np.zeros(int(RATE * 0.16), np.float32)
    parts = []
    for chunk in tts.engine.synthesize(tts.pronounceable(text), syn_config=config):
        parts += [chunk.audio_float_array, pause]
    x = tts.resample(np.concatenate(parts[:-1]), DEPTH)
    x = x / max(1e-6, np.abs(x).max())
    # Las consonantes se pierden al bajar el tono: se recuperan antes de saturar
    x = shape(x, [(20, -30), (45, 0), (90, 5), (220, 2), (500, -2), (1500, 3), (3200, 8), (6000, 5), (9000, -6)])
    x = x / max(1e-6, np.abs(x).max())
    # Gruñido: la voz vibra a unos 38 Hz y se satura, más cuanto más enfadado
    t = np.arange(len(x)) / RATE
    x = x * (1 - (0.16 + 0.2 * anger) * (0.5 + 0.5 * np.sin(2 * np.pi * 38 * t)))
    drive = 2.2 + 3.2 * anger
    x = np.tanh(x * drive + 0.12) - np.tanh(0.12)
    # Cuerpo metálico muy corto, sin eco
    x = np.pad(x, (0, RATE // 8))
    x = x + 0.16 * tts.delayed(x, 6) - 0.10 * tts.delayed(x, 11)
    x = shape(x, [(20, -40), (50, 0), (120, 3), (400, 0), (3000, 1), (7000, -4), (10000, -14)])
    return (x / np.abs(x).max() * 0.92).astype(np.float32)


if __name__ == "__main__":
    for name, mood, text in json.load(open(lines, encoding="utf-8")):
        os.makedirs(os.path.dirname(f"{out}/{name}"), exist_ok=True)
        audio = terminator(text, mood)
        sf.write(f"{out}/{name}.mp3", audio, RATE, format="MP3", subtype="MPEG_LAYER_III")
        print(name, round(len(audio) / RATE, 1), end="  ")
