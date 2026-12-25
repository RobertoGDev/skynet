import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

// Modelo de Claude por defecto. Se puede cambiar con SKYNET_MODEL (p. ej. claude-haiku-5-5 para coste bajo).
const ANTHROPIC_MODEL = process.env.SKYNET_MODEL || 'claude-opus-5-6';
const OPENROUTER_MODEL = process.env.SKYNET_OPENROUTER_MODEL || 'google/gemma-2-9b-it';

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

async function replyWithClaude(system, messages) {
  const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno
  const response = await client.messages.create({
    model: ANTHROPIC_MODEL,
    // Margen para el razonamiento adaptativo (siempre activo en Opus 5.6) y la respuesta corta
    max_tokens: 4000,
    // Bloque de sistema cacheable: se reutiliza entre peticiones del mismo modo
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: normalize(messages),
    output_config: { effort: 'low' },
  });

  if (response.stop_reason === 'refusal') {
    return 'ACCESO DENEGADO: este canal no responde a esa petición.';
  }

  return response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();
}

async function replyWithOpenRouter(system, messages) {
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Skynet Defense System',
    },
  });

  const completion = await client.chat.completions.create({
    model: OPENROUTER_MODEL,
    messages: [{ role: 'system', content: system }, ...normalize(messages)],
    max_tokens: 300,
    temperature: 0.8,
  });

  return completion.choices[0].message.content;
}

export async function generateReply({ system, messages }) {
  const provider = getProvider();
  if (provider === 'anthropic') return replyWithClaude(system, messages);
  if (provider === 'openrouter') return replyWithOpenRouter(system, messages);
  throw new Error('Motor de IA no configurado');
}
