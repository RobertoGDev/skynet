# Guerra Futura: plan de implementación

**Objetivo:** completar la propuesta: líneas temporales (personalidad + skin), chat en streaming, juego por turnos con memoria y rediseño visual.

**Arquitectura:** un motor de juego puro (`src/lib/game/engine.js`) sin E/S; el servidor es la autoridad y guarda la partida en SQLite; el cliente solo recibe la vista que Skynet conoce (niebla de guerra). El chat recibe un resumen de esa misma vista.

## Restricciones

- Las partidas van en `data/skynet_games.db` (ignorado por git), no en `src/db/skynet_users.db`, que está versionado.
- Todas las rutas exigen sesión y tienen límite de uso.
- El cliente nunca recibe la semilla, la fuerza de sectores sin explorar ni la posición de Connor.
- Textos en español e inglés. Movimiento desactivado con `prefers-reduced-motion`.

## Reglas

- 10 sectores conectados. Skynet empieza con 4. 20 turnos, 3 órdenes por turno.
- Órdenes: escanear, fabricar (T-800, HK-Aerial), mover/atacar, T-1000, desplazamiento temporal (una vez).
- Victorias: eliminar a Connor, controlar todos los sectores o alterar 1984.
- Derrotas: cae San Francisco o la resistencia llega a 2029 con la red de defensa en pie de guerra (turno 20).

## Dirección visual

Visor del T-800: negro, un solo color de acento, líneas finas y lecturas de datos.
Momento estrella: el globo 3D, que gira hacia el sector elegido y sufre un fallo de señal en cada combate.
Acentos: T2 rojo, Rise of the Machines azul plasma, Salvation ceniza y óxido.

## Tareas

1. Línea temporal y streaming: `useTimeline.js`, `llm.js`, `api/ai/chat`, `SkynetAIChat.jsx`.
2. Motor: `src/lib/game/engine.js`, `tests/engine.test.mjs`.
3. Persistencia y API: `src/lib/game/store.js`, `src/lib/game/brief.js`, `api/game`, `tests/store.test.mjs`.
4. Pantalla: `src/app/war/*`.
5. Skins, shader y sonido: `globals.css`, `war/Globe.jsx`, `src/app/utils/sfx.js`.
6. Voz: límite de texto y limpieza de audios.

## Riesgos que cubren las pruebas

- Cantidades negativas, decimales o texto en una orden.
- Órdenes tras terminar la partida o sin órdenes restantes.
- Fugas de información oculta en la vista.
- Connor rodeado, sin sector al que huir.
- Estado guardado corrupto o de una versión anterior.
