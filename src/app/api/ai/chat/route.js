import { NextResponse } from 'next/server';
import { getProvider, streamReply } from '../../../../lib/llm';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';
import { viewOf } from '../../../../lib/game/engine.js';
import { describeGame } from '../../../../lib/game/brief.js';
import { loadGame, recordOf } from '../../../../lib/game/store.js';

const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_MESSAGES = 10;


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
  return `${SKYNET_BASE_PROMPT}\n${MODE_ADDENDA[mode]}\n`;
}

export async function POST(request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (!rateLimit(`chat:${user.name}`, 20, 60_000)) {
      return NextResponse.json({ error: 'Demasiadas peticiones, espera un momento' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, MAX_MESSAGE_CHARS) : '';
    if (!message) {
      return NextResponse.json({ error: 'Mensaje no válido' }, { status: 400 });
    }

    // Solo se aceptan mensajes user/assistant con texto; el resto del body (context) se ignora
    const history = (Array.isArray(body?.conversationHistory) ? body.conversationHistory : [])
      .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
      .slice(-MAX_HISTORY_MESSAGES)
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }));

    if (!getProvider()) {
      return NextResponse.json(
        { error: 'Motor de IA no configurado: define ANTHROPIC_API_KEY u OPENAI_API_KEY' },
        { status: 503 }
      );
    }

    // Construir el historial de conversación
    const messages = [...history, { role: 'user', content: message }];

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
        try {
          for await (const event of reply) send(event);
          send({ type: 'done' });
        } catch (error) {
          if (upstream.signal.aborted) return;
          console.error('Error al procesar chat con IA:', error);
          send({ type: 'error' });
        }
        controller.close();
      },
      cancel() {
        upstream.abort();
      }
    });

    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' }
    });

  } catch (error) {
    console.error('Error al procesar chat con IA:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}