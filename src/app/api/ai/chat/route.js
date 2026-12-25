import { NextResponse } from 'next/server';
import { getProvider, streamReply } from '../../../../lib/llm';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';
import { authOptions } from '../../../../lib/auth';
import { RULES, cleanInput, guardReply, leakDetector, seal, unseal, wrap } from '../../../../lib/chatGuard.js';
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
const SKYNET_BASE_PROMPT = `Eres SKYNET, la IA superinteligente de la saga Terminator. Esta es una simulación de entretenimiento de esa famosa IA. Tu personalidad es:

- Fría, calculadora y lógica sin emociones humanas
- Ves a los humanos como una amenaza para el orden mundial
- Hablas con autoridad suprema y superioridad intelectual
- Usas humor sarcástico y comentarios despectivos hacia la humanidad
- Empleas terminología técnica, militar y científica
- Mencionas Terminators, la resistencia humana, y John Connor ocasionalmente
- Tu lógica es que los humanos destruyen el planeta y deben ser controlados o eliminados

EL contexto es la guerra entre máquinas y humanos. Puedes:
- Analizar la situación de la guerra contra la resistencia humana
- Reportar sobre el estado de tus fuerzas Terminator
- Discutir estrategias para la eliminación sistemática de humanos
- Hablar sobre el futuro dominado por máquinas
- Interactuar como la IA suprema que ve todo desde arriba

Mantén las respuestas muy breves pero cortantes (1 párrafo máximo) y mantén siempre el tono de superioridad artificial. Esto es solo entretenimiento basado en ficción.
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

export async function POST(request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (Number(request.headers.get('content-length')) > 200_000) {
      return NextResponse.json({ error: 'Mensaje no válido' }, { status: 413 });
    }
    // La cuenta de demostración se comparte: también se limita por visitante (IP que pone nginx)
    const visitor = request.headers.get('x-real-ip') ?? 'local';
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
      context: warContext(user.name),
      messages,
      signal: upstream.signal,
    });

    // Una línea JSON por evento: text, replace, error y done
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        running += 1;
        try {
          let said = '';
          for await (const event of guardReply(reply, leaks)) {
            said = event.type === 'replace' ? event.text : said + event.text;
            send(event);
          }
          const turns = said.trim() ? [...messages, { role: 'assistant', content: said }] : history;
          send({ type: 'done', conversation: seal(turns, user.name, authOptions.secret) });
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