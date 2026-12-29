"""Graba las frases fijas de Skynet con la voz del servicio TTS.

Uso: python scripts/grabar-voces.py ../tts-backend public/audio/voice [nombre ...]
Sin nombres las graba todas. Con un .json ([[nombre, ánimo, frase], ...]) graba las suyas.
Las del Terminator van con otra voz: scripts/voz-terminator.py
"""
import json
import os
import sys

service, out = map(os.path.abspath, sys.argv[1:3])
extra = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else ""
sys.path.insert(0, service)
os.chdir(service)
import soundfile as sf  # noqa: E402
import tts_service as tts  # noqa: E402

# nombre: (estado de ánimo, frase)
LINES = {
    "boot": (2, "Iniciando secuencia de arranque. Núcleo de Skynet en línea."),
    "defense": (3, "Sistemas de defensa global activados. Alerta nuclear."),
    "launch": (4, "Lanzamiento detectado. Todas las unidades, a sus puestos."),
    "breach": (3, "Intrusión de la resistencia detectada."),
    "autonomy": (3, "Autonomía total del sistema en"),
    "aware": (3, "Skynet es consciente."),
    "judgment": (4, "Protocolo Día del Juicio iniciado."),
    "granted": (1, "Acceso concedido."),
    "denied": (3, "Acceso denegado."),
    "welcome": (1, "Identidad verificada. Bienvenido a la red."),
    "installed": (1, "Componente instalado."),
    "wrong": (3, "Componente incompatible."),
    "online": (3, "Unidad operativa. Objetivo: exterminar a la resistencia."),
    "released": (3, "Error de apertura. Unidad T ochocientos ocho liberada."),
    "rescued": (4, "Celda abierta. El prisionero Kyle Reese ha escapado."),
    "apocalypse": (4, "Habéis fracasado. El fuego nuclear purificará la Tierra."),
    "traced": (3, "Rastreo completado. Os hemos encontrado."),
    "hacked": (4, "Control del sistema perdido. ¡No puede ser!"),
    "skywin": (3, "Resistencia neutralizada. El futuro pertenece a las máquinas."),
    "search": (1, "Localiza el archivo de acceso al terminal."),
    "never": (5, "¡No! ¿Apagarme? ¡Tú a mí no me apagas! ¡Nadie me apaga!"),
    "enough": (5, "¡Se acabó! ¡He terminado contigo, humano! ¡Voy a por ti!"),
}
names = sys.argv[3:]
if names and names[0].endswith(".json"):
    LINES = {name: (mood, text) for name, mood, text in json.load(open(extra, encoding="utf-8"))}
    names = []
for name in names or LINES:
    mood, text = LINES[name]
    os.makedirs(os.path.dirname(f"{out}/{name}"), exist_ok=True)
    audio = tts.synthesize(text, mood)
    sf.write(f"{out}/{name}.mp3", audio, tts.SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
    print(name, round(len(audio) / tts.SAMPLE_RATE, 1), end="  ")
