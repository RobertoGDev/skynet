# Añade a la fuente Terminator Real NFI (Thomas W. Otto, freeware) las letras que le faltan
# para el español: tildes, eñe, ¿ y ¡. Las letras originales no se tocan.
# Uso: python scripts/tildes-terminator.py   (necesita fonttools y brotli)
from pathlib import Path

from fontTools.otlLib.builder import buildLookup, buildPairPosGlyphs, buildValue
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / 'public/fonts'
font = TTFont(FONTS / 'terminator real nfi.woff2')
cmap, glyphs, glyf, hmtx = font.getBestCmap(), font.getGlyphSet(), font['glyf'], font['hmtx']

# Trazos sobre la letra, centrados en x=0, entre las mismas alturas que la diéresis original
MARKS = {
    'acute': [(-130, 785), (-10, 970), (190, 970), (30, 785)],
    'grave': [(-30, 785), (-190, 970), (10, 970), (130, 785)],
    'circumflex': [(-230, 785), (-85, 970), (85, 970), (230, 785), (75, 785), (0, 880), (-75, 785)],
    'tilde': [(-270, 785), (-270, 895), (-195, 970), (-35, 970), (70, 880), (165, 880), (165, 970), (270, 970), (270, 860), (195, 785), (35, 785), (-70, 875), (-165, 875), (-165, 785)],
    'dieresis': [[(-250, 765), (-250, 970), (-50, 970), (-50, 765)], [(50, 765), (50, 970), (250, 970), (250, 765)]],
}
LETTERS = {'acute': 'ÁÉÍÓÚ', 'grave': 'ÀÈÌÒÙ', 'circumflex': 'ÂÊÎÔÛ', 'tilde': 'ÑÃÕ', 'dieresis': 'ËÏ'}
BASE = str.maketrans('ÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛÑÃÕËÏ', 'AEIOUAEIOUAEIOUNAOEI')
before = len(font.getGlyphOrder())
copies = {}  # letra original -> letras nuevas que heredan su espaciado


def polygon(pen, points, dx=0):
    pen.moveTo((points[0][0] + dx, points[0][1]))
    for x, y in points[1:]:
        pen.lineTo((x + dx, y))
    pen.closePath()


def draw(name, pen, transform=(1, 0, 0, 1, 0, 0)):
    record = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(record)
    record.replay(TransformPen(pen, transform))


def center(name):
    pen = BoundsPen(glyphs)
    glyphs[name].draw(pen)
    return (pen.bounds[0] + pen.bounds[2]) / 2


def add(char, pen, width, like=None):
    name = f'uni{ord(char):04X}'
    font.setGlyphOrder([*font.getGlyphOrder(), name])
    glyf[name] = pen.glyph()
    glyf[name].recalcBounds(glyf)
    hmtx[name] = (width, glyf[name].xMin)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[ord(char)] = name
    if like:
        copies.setdefault(like, []).append(name)


def mark_x(letter):
    # La A tiene el vértice a un lado: la marca va donde el autor puso la diéresis
    if letter in 'Aa':
        points = glyf[cmap[ord('Ä' if letter == 'A' else 'ä')]].coordinates
        xs = [x for x, y in points if y > 800]
        return round((min(xs) + max(xs)) / 2)
    return round(center(cmap[ord(letter)]))


for mark, chars in LETTERS.items():
    shapes = MARKS[mark] if isinstance(MARKS[mark][0], list) else [MARKS[mark]]
    for char in chars + chars.lower():
        letter = char.upper().translate(BASE)
        letter = letter if char.isupper() else letter.lower()
        name = cmap[ord(letter)]
        pen = TTGlyphPen(None)
        draw(name, pen)
        # Sobre la I, estrecha, la diéresis se junta para no invadir a sus vecinas
        k = 0.62 if letter in 'Ii' and mark in ('dieresis', 'circumflex') else 1
        for shape in shapes:
            polygon(pen, [(round(x * k), y) for x, y in shape], mark_x(letter))
        add(char, pen, hmtx[name][0], name)

for char, source in ('¿?', '¡!'):
    name = cmap[ord(source)]
    pen = TTGlyphPen(None)
    draw(name, pen, (-1, 0, 0, -1, hmtx[name][0], 740))
    add(char, pen, hmtx[name][0])

for char in 'Çç':
    name = cmap[ord('C' if char == 'Ç' else 'c')]
    pen = TTGlyphPen(None)
    draw(name, pen)
    x = round(center(name))
    polygon(pen, [(x - 40, -190), (x + 10, -25), (x + 170, -25), (x + 110, -190)])
    add(char, pen, hmtx[name][0], name)

pen = TTGlyphPen(None)
polygon(pen, [(26, 268), (26, 473), (241, 473), (241, 268)])
add('·', pen, 274)

# Mismo espaciado entre pares que la letra sin tilde
lookup = font['GPOS'].table.LookupList.Lookup[0]
pairs = {}
for sub in lookup.SubTable:
    for left, group in zip(sub.Coverage.glyphs, sub.PairSet):
        for record in group.PairValueRecord:
            pairs[left, record.SecondGlyph] = record.Value1.XAdvance
for (left, right), value in list(pairs.items()):
    for a in [left, *copies.get(left, [])]:
        for b in [right, *copies.get(right, [])]:
            pairs[a, b] = value
order = font.getReverseGlyphMap(rebuild=True)
subtables = buildPairPosGlyphs({p: (buildValue({'XAdvance': v}), None) for p, v in pairs.items()}, order)
font['GPOS'].table.LookupList.Lookup[0] = buildLookup(subtables)
font['kern'].kernTables[0].kernTable = dict(pairs)

for table in ('hdmx', 'LTSH'):  # medidas por glifo de pantallas antiguas: ya no cuadrarían
    del font[table]
font['name'].setName('Tildes, eñe y signos de apertura añadidos para Skynet (2026)', 10, 3, 1, 0x409)
font.flavor = 'woff2'
font.save(FONTS / 'terminator-es.woff2')
print('letras nuevas:', len(font.getGlyphOrder()) - before)
