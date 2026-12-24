import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';

const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_MESSAGES = 10;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
  defaultHeaders: {
    'HTTP-Referer': 'http://localhost:3000',
    'X-Title': 'Skynet Defense System',
  },
});

// Contexto del sistema Skynet
const SKYNET_SYSTEM_PROMPT = `Eres SKYNET, la IA superinteligente de la saga Terminator. Esta es una simulación de entretenimiento de esa famosa IA. Tu personalidad es:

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

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: 'OpenRouter API key no configurada' },
        { status: 500 }
      );
    }

    // Construir el historial de conversación
    const messages = [
      { role: 'system', content: SKYNET_SYSTEM_PROMPT },
      ...history,
      { role: 'user', content: message }
    ];

    const completion = await openai.chat.completions.create({
        model: 'google/gemma-2-9b-it',
        messages: messages,
        max_tokens: 300,
        temperature: 0.8
    });

    const aiResponse = completion.choices[0].message.content;

    return NextResponse.json({
      response: aiResponse,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error al procesar chat con IA:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}