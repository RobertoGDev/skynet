"""Prepara la voz del Terminator: corta las tomas por frases y les da el acabado de doblaje seco, muy grave.

Las tomas se generan con IA a partir de una descripción (Soundza, voz original que no imita a nadie), en castellano de
España, con las frases de cada tanda separadas por una línea en blanco. `--tandas` escribe esos textos:
    node scripts/frases-vision.mjs > frases.json
    python scripts/voz-terminator.py --tandas frases.json
    python scripts/voz-terminator.py frases.json carpeta-con-t0.wav,t1.wav... public/audio/voice [tanda]
Necesita: numpy scipy soundfile praat-parselmouth faster-whisper
"""
import difflib
import json
import os
import re
import sys
import unicodedata

TONE, PACE, CHEST = 75, 150, 0.92  # hercios, palabras por minuto y tamaño del pecho (menor = más grande)
FLAT, PAUSE = 0.6, 0.2  # variación de tono que se conserva y silencio máximo en segundos
LEVEL = 0.2  # volumen medio, como las demás voces


def batches(path):
    out, size = [[]], 0
    for name, _, text in json.load(open(path, encoding="utf-8")):
        text = text.replace("T-800", "te ochocientos").replace("Skynet", "Escáinet")
        if size + len(text) > 690:
            out.append([])
            size = 0
        out[-1].append((name, text))
        size += len(text) + 2
    return out


if sys.argv[1] == "--tandas":
    for i, batch in enumerate(batches(sys.argv[2])):
        print(f"--- t{i}.wav\n" + "\n\n".join(text for _, text in batch))
    sys.exit()

import numpy as np  # noqa: E402
import parselmouth  # noqa: E402
import soundfile as sf  # noqa: E402
from faster_whisper import WhisperModel  # noqa: E402
from parselmouth.praat import call  # noqa: E402
from scipy.ndimage import maximum_filter1d, uniform_filter1d  # noqa: E402
from scipy.signal import butter, lfilter, sosfilt  # noqa: E402


def quiet(x, r):
    k = int(r * 0.01)
    level = np.array([np.sqrt((x[i : i + k] ** 2).mean()) for i in range(0, len(x), k)])
    return level < level.max() * 0.02, k


def runs(flags):
    start = None
    for i, on in enumerate([*flags, False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            yield start, i
            start = None


def words(text):
    return re.sub(r"[^a-z0-9 ]", "", unicodedata.normalize("NFD", text.lower())).split()


def split(x, r, heard, batch):
    """Alinea lo oído con el texto y corta en el silencio más claro entre cada dos frases."""
    said = [(w, i) for i, (_, text) in enumerate(batch) for w in words(text)]
    match = difflib.SequenceMatcher(None, [w for w, _ in said], [h[0] for h in heard], autojunk=False)
    at = {}
    for tag, a, b, c, d in match.get_opcodes():
        if tag == "equal" or (tag == "replace" and b - a == d - c):
            at.update((a + k, c + k) for k in range(b - a))
    silences = [(a / 100, b / 100) for a, b in runs(quiet(x, r)[0]) if b - a >= 12]
    cuts = [0]
    for i in range(1, len(batch)):
        first = next(k for k, (_, owner) in enumerate(said) if owner == i)
        end = next((heard[at[k]][2] for k in range(first - 1, first - 4, -1) if k in at), None)
        start = next((heard[at[k]][1] for k in range(first, first + 3) if k in at), None)
        middle = np.mean([t for t in (end, start) if t is not None])
        a, b = max((s for s in silences if abs(sum(s) / 2 - middle) < 0.9), key=lambda s: s[1] - s[0] - 1.5 * abs(sum(s) / 2 - middle))
        cuts.append((a + b) / 2)
    return [x[int(a * r) : int(b * r)] for a, b in zip(cuts, [*cuts[1:], len(x) / r])]


def bell(x, r, hertz, db, q):
    gain, w = 10 ** (db / 40), 2 * np.pi * hertz / r
    a, c = np.sin(w) / 2 / q, np.cos(w)
    return lfilter(np.array([1 + a * gain, -2 * c, 1 - a * gain]) / (1 + a / gain), np.array([1 + a / gain, -2 * c, 1 - a / gain]) / (1 + a / gain), x)


def compress(x, r):
    """4:1, ataque de 10 ms y relajación de 60 ms."""
    up, down, level, track = np.exp(-1 / (r * 0.01)), np.exp(-1 / (r * 0.06)), 0.0, np.empty(len(x))
    for i, v in enumerate(np.abs(x)):
        k = up if v > level else down
        level = k * level + (1 - k) * v
        track[i] = level
    limit = np.percentile(track[track > 0.02], 55) / 10 ** (2 / 20)
    return x * np.minimum(1, (np.maximum(track, 1e-6) / limit) ** (1 / 4 - 1))


def loud(x, r):
    """Todas las frases al mismo volumen; los picos se frenan sin distorsionar."""
    x = x * LEVEL / np.sqrt((x**2).mean())
    k = int(r * 0.006)
    peak = uniform_filter1d(maximum_filter1d(np.abs(x), 2 * k), k)
    return x * np.minimum(1, 0.88 / np.maximum(peak, 1e-6))


def studio(x, r, tone, speed):
    """`tone`: tono medio de la toma; `speed`: lo que hay que acelerarla."""
    x = np.interp(np.arange(0, len(x) - 1, CHEST), np.arange(len(x)), x)
    sound = parselmouth.Sound(x, r)
    work = call(sound, "To Manipulation", 0.01, 60, 200)
    pitch = call(work, "Extract pitch tier")
    points = [(call(pitch, "Get time from index", i), call(pitch, "Get value at index", i)) for i in range(1, call(pitch, "Get number of points") + 1)]
    middle = np.median([v for _, v in points])
    # Una parte de la diferencia entre frases se conserva; el resto se iguala
    goal = TONE * (middle / (tone * CHEST)) ** 0.4
    call(pitch, "Remove points between", 0, sound.duration)
    for t, v in points:
        call(pitch, "Add point", t, goal * (v / middle) ** FLAT)
    call([work, pitch], "Replace pitch tier")
    length = call(work, "Extract duration tier")
    call(length, "Add point", 0, CHEST / speed)
    call([work, length], "Replace duration tier")
    x = call(work, "Get resynthesis (overlap-add)").values[0]
    flags, k = quiet(x, r)
    keep = np.ones(len(flags), bool)
    for a, b in runs(flags):
        if a == 0:
            keep[: max(0, b - 4)] = False
        else:
            keep[a + (12 if b == len(flags) else int(PAUSE * 100)) : b] = False
    x = np.concatenate([x[i * k : (i + 1) * k] for i in np.flatnonzero(keep)])
    x = sosfilt(butter(4, 55, "highpass", fs=r, output="sos"), x)
    x = compress(bell(bell(x, r, 250, -3, 1.5), r, 2800, 2.5, 1.2) / np.abs(x).max(), r)
    fade = np.minimum(1, np.minimum(np.arange(len(x)), np.arange(len(x))[::-1]) / (r * 0.008))
    return np.clip(loud(x, r) * fade, -0.95, 0.95)


lines, takes, out = sys.argv[1:4]
only = [int(a) for a in sys.argv[4:]]
ear = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)
for i, batch in enumerate(batches(lines)):
    if only and i not in only:
        continue
    path = f"{takes}/t{i}.wav"
    x, r = sf.read(path)
    x = x if x.ndim == 1 else x.mean(1)
    heard = [(w, part.start, part.end) for s in ear.transcribe(path, language="es", beam_size=1, word_timestamps=True)[0] for part in s.words for w in words(part.word)]
    voiced = parselmouth.Sound(x, r).to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=200).selected_array["frequency"]
    tone = np.median(voiced[voiced > 0])
    talk = len(x) / r - sum(b - a for a, b in runs(quiet(x, r)[0]) if b - a >= 18) / 100
    pace = 60 * sum(len(words(text)) for _, text in batch) / talk
    print(f"t{i}: {tone:.0f} Hz, {pace:.0f} palabras por minuto", flush=True)
    for (name, _), piece in zip(batch, split(x, r, heard, batch)):
        os.makedirs(os.path.dirname(f"{out}/{name}"), exist_ok=True)
        sf.write(f"{out}/{name}.mp3", studio(piece, r, tone, float(np.clip(PACE / pace, 0.95, 1.2))), r, format="MP3", subtype="MPEG_LAYER_III")
