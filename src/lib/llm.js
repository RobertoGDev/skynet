import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

// Modelo de Claude por defecto. Se puede cambiar con SKYNET_MODEL (p. ej. claude-haiku-5-5 para coste bajo).
const ANTHROPIC_MODEL = process.env.SKYNET_MODEL || 'claude-opus-5-6';
const OPENROUTER_MODEL = process.env.SKYNET_OPENROUTER_MODEL || 'google/gemma-2-9b-it';
const REFUSAL = 'ACCESO DENEGADO: este canal no responde a esa petición.';

// Proveedor activo: Claude si hay ANTHROPIC_API_KEY; OpenRouter si solo hay OPENAI_API_KEY.
export function getProvider() {
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openrouter';
  return null;
}

// La conversación debe empezar por un mensaje del usuario.
function normalize(messages) {
  const start = messages.findIndex((m) => m.role === 'user');
  return start === -1 ? [] : messages.slice(start);
}

async function* streamClaude({ system, context, messages, signal }) {
  const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno
  const stream = client.messages.stream(
    {
      model: ANTHROPIC_MODEL,
      // Margen para el razonamiento adaptativo (siempre activo en Opus 5.6) y la respuesta corta
      max_tokens: 4000,
      // La personalidad es estable y cacheable; el estado de la guerra cambia y va después
      system: [
        { type: 'text', text: system, cache_control: { type: 'ephemeral' } },
        ...(context ? [{ type: 'text', text: context }] : []),
      ],
      messages: normalize(messages),
      output_config: { effort: 'low' },
    },
    { signal }
  );

  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      yield { type: 'text', text: event.delta.text };
    }
  }

  const final = await stream.finalMessage();
  // Una negativa puede llegar a mitad: sustituye lo ya mostrado
  if (final.stop_reason === 'refusal') yield { type: 'replace', text: REFUSAL };
}

async function* streamOpenRouter({ system, context, messages, signal }) {
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Skynet Defense System',
    },
  });

  const stream = await client.chat.completions.create(
    {
      model: OPENROUTER_MODEL,
      messages: [{ role: 'system', content: context ? `${system}\n${context}` : system }, ...normalize(messages)],
      max_tokens: 300,
      temperature: 0.8,
      stream: true,
    },
    { signal }
  );

  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield { type: 'text', text };
  }
}

// Emite { type: 'text' } con cada fragmento y { type: 'replace' } si hay que sustituir lo anterior.
export function streamReply(options) {
  const provider = getProvider();
  if (provider === 'anthropic') return streamClaude(options);
  if (provider === 'openrouter') return streamOpenRouter(options);
  throw new Error('Motor de IA no configurado');
}
