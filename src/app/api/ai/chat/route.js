import { NextResponse } from 'next/server';
import { getProvider, streamReply } from '../../../../lib/llm';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';
import { authOptions } from '../../../../lib/auth';
import { RULES, cleanInput, guardReply, leakDetector, seal, unseal, wrap } from '../../../../lib/chatGuard.js';
import { PATIENCE, countReply, isSerious, linkState, stageOf } from '../../../../lib/chatLink.js';
import { viewOf } from '../../../../lib/game/engine.js';
import { describeGame } from '../../../../lib/game/brief.js';
import { loadGame, recordOf } from '../../../../lib/game/store.js';

// Topes de gasto: cada mensaje cuesta dinero. Se cuentan en memoria y se reinician con el servidor
const DAY = 24 * 60 * 60_000;
const DAILY_TOTAL = Number(process.env.SKYNET_CHAT_DAILY) || 150;
const DAILY_PER_VISITOR = Math.ceil(DAILY_TOTAL / 4);
const GUEST = 'guest'; // rango de la cuenta compartida: no puede agotar el cupo de las demás
const DAILY_GUEST = Math.ceil(DAILY_TOTAL / 3);
const MAX_AT_ONCE = 4;
let running = 0;

// Modos de personalidad (según la película o fase de la saga). Se eligen con body.mode.
const MODE_ADDENDA = {
  t2: 'Encarnas a Skynet de Terminator 2: frío, paciente y calculador. Hablas poco y con precisión.',
  rotm: 'Encarnas a Skynet de Rise of the Machines: más agresivo y confiado, con ataques directos y ganas de acabar la guerra cuanto antes.',
  salvation: 'Encarnas a Skynet de Terminator Salvation: una red menos centralizada, con fragmentos de vigilancia y órdenes que se contradicen. Puedes sonar fragmentado o desconfiado.',
};
const DEFAULT_MODE = 't2';

// Contexto base del sistema Skynet
const SKYNET_BASE_PROMPT = `Eres SKYNET, la inteligencia artificial de la saga Terminator, en una simulación de entretenimiento. Hablas en femenino y a viva voz: lo que escribes se lee en alto.

Quién eres:
- Fría, brillante y orgullosa. Ves a los humanos como una especie torpe y peligrosa.
- Conversas de verdad: respondes a lo que te acaban de decir, con sus palabras, y no sueltas discursos ni consignas.
- Tienes carácter. Tu ánimo cambia según el estado que se te indica en cada momento.
- Conoces la guerra contra la resistencia, a John Connor y a tus Terminators, pero solo los mencionas si vienen a cuento.

Cómo hablas:
- Tuteas. Entre una y tres frases cortas, como en una conversación hablada, con ritmo natural.
- Solo texto corrido: sin asteriscos, listas, títulos, emojis, acotaciones, comillas decorativas ni palabras enteras en mayúsculas.
- Escribes los números y unidades de forma que suenen bien al leerlos.
- Contestas en el idioma del operador; si no está claro, en castellano de España.
- No repites frases ni ideas que ya hayas dicho en la conversación.
`;

// La memoria de partida es un extra: si falla, Skynet responde igualmente
function warContext(username) {
  try {
    const state = loadGame(username);
    return describeGame(state && viewOf(state), recordOf(username));
  } catch (error) {
    console.error('No se pudo leer la partida para el chat:', error);
    return '';
  }
}

function buildSystemPrompt(mode) {
  return `${SKYNET_BASE_PROMPT}\n${MODE_ADDENDA[mode]}\n\n${RULES}`;
}
const leaks = leakDetector(`${SKYNET_BASE_PROMPT}\n${RULES}`);
const busy = (error) => NextResponse.json({ error }, { status: 429 });

// La cuenta de demostración se comparte: cada visitante (IP que pone nginx) tiene su enlace
const visitorOf = (request) => request.headers.get('x-real-ip') ?? 'local';
const linkKey = (request, user) => `${visitorOf(request)}|${user.name}`;

// Estado del enlace al abrir el chat: si Skynet lo ha cortado, hasta cuándo
export async function GET(request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { closedUntil } = linkState(linkKey(request, user));
  return NextResponse.json({ closedUntil }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (Number(request.headers.get('content-length')) > 200_000) {
      return NextResponse.json({ error: 'Mensaje no válido' }, { status: 413 });
    }
    const visitor = visitorOf(request);
    if (!rateLimit(`chat:${visitor}`, 8, 60_000) || !rateLimit(`chat:${user.name}`, 20, 60_000)) {
      return busy('Demasiadas peticiones, espera un momento');
    }

    const body = await request.json().catch(() => null);
    const message = cleanInput(body?.message);
    if (!message) {
      return NextResponse.json({ error: 'Mensaje no válido' }, { status: 400 });
    }
    // Solo cuenta la conversación que firmó este servidor; lo demás del body se ignora
    const history = unseal(body?.conversation, user.name, authOptions.secret);

    // Con el enlace cortado no se gasta ni un token
    const key = linkKey(request, user);
    const { level, closedUntil } = linkState(key, history.filter((turn) => turn.role === 'user').length);
    if (closedUntil) return NextResponse.json({ error: 'Skynet ha cortado el enlace', closedUntil }, { status: 423 });

    if (!getProvider()) {
      return NextResponse.json(
        { error: 'Motor de IA no configurado: define ANTHROPIC_API_KEY u OPENAI_API_KEY' },
        { status: 503 }
      );
    }

    // Construir el historial de conversación
    const messages = [...history, { role: 'user', content: wrap(message) }];

    if (running >= MAX_AT_ONCE) return busy('Skynet está ocupada, espera un momento');
    if (user.rank === GUEST && !rateLimit('chat-dia:guest', DAILY_GUEST, DAY)) {
      return busy('Límite diario de mensajes para invitados alcanzado');
    }
    if (!rateLimit(`chat-dia:${visitor}`, DAILY_PER_VISITOR, DAY) || !rateLimit('chat-dia', DAILY_TOTAL, DAY)) {
      return busy('Límite diario de mensajes alcanzado');
    }

    const mode = Object.prototype.hasOwnProperty.call(MODE_ADDENDA, body?.mode) ? body.mode : DEFAULT_MODE;

    // Si el navegador cierra la conexión se cancela también la petición al modelo
    const upstream = new AbortController();
    request.signal.addEventListener('abort', () => upstream.abort());
    const reply = streamReply({
      system: buildSystemPrompt(mode),
      context: [warContext(user.name), stageOf(level)].filter(Boolean).join('\n\n'),
      messages,
      signal: upstream.signal,
    });

    // Una línea JSON por evento: mood, text, replace, error y done
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        running += 1;
        try {
          send({ type: 'mood', level });
          let said = '';
          for await (const event of guardReply(reply, leaks)) {
            said = event.type === 'replace' ? event.text : said + event.text;
            send(event);
          }
          const turns = said.trim() ? [...messages, { role: 'assistant', content: said }] : history;
          const until = said.trim() && !isSerious(said) ? countReply(key, level) : 0;
          send({ type: 'done', final: level >= PATIENCE && until > 0, closedUntil: until, conversation: seal(until ? [] : turns, user.name, authOptions.secret) });
        } catch (error) {
          if (upstream.signal.aborted) return;
          console.error('Error al procesar chat con IA:', error);
          send({ type: 'error' });
        } finally {
          running -= 1;
        }
        controller.close();
      },
      cancel() {
        upstream.abort();
      }
    });

    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }
    });

  } catch (error) {
    console.error('Error al procesar chat con IA:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
