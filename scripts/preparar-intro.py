"""Prepara la batería de la intro para que se repita sin pausa.

Quita el silencio inicial, deja 24 negras exactas a 170 pulsos y suma la cola al principio,
como si la vuelta anterior aún sonara. Alrededor quedan 0,2 s de margen de la propia vuelta:
así el relleno que añade el MP3 cae fuera del tramo que repite el motor (TURN en engine.js).

Uso: python scripts/preparar-intro.py original.wav public/audio/sfx/drums.mp3
"""
import sys

import numpy as np
import soundfile as sf

source, out = sys.argv[1:3]
x, rate = sf.read(source, always_2d=True)
loud = np.abs(x).max(1)
first = max(0, int(np.argmax(loud > 0.01 * loud.max())) - int(0.002 * rate))
turn, margin = round(24 * 60 / 170 * rate), round(0.2 * rate)
body = x[first : first + turn].copy()
tail = x[first + turn :]
body[: len(tail)] += tail
body *= 0.89 / np.abs(body).max()
sf.write(out, np.concatenate([body[-margin:], body, body[:margin]]), rate, format="MP3", subtype="MPEG_LAYER_III")
print("vuelta", turn / rate, "s; cola sumada", len(tail) / rate, "s")
