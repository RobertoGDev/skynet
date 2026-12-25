import { spawn } from 'child_process';
import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';

const ALLOWED_SCRIPTS = new Set(['skynet_system.sh']);
const LANGUAGES = new Set(['es', 'en']);
const RUN_TIMEOUT_MS = 90_000;

const escapeHtml = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const COLORS = { '0;31': 'red', '1;33': 'amber', '0;36': 'ice', '1;37': 'white', 1: 'bold' };

// Se escapa el HTML ANTES de convertir los códigos ANSI: los códigos ANSI no
// contienen caracteres HTML, así que los <span> generados no quedan escapados.
const ansiToHtml = (text) =>
  text.replace(/\u001b\[([\d;]*)m/g, (_, code) => (COLORS[code] ? `<span data-c="${COLORS[code]}">` : '</span>'));

export async function POST(req) {
  try {
    // Solo usuarios con sesión; el nombre sale de la sesión, nunca del body
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (!rateLimit(`terminal:${user.name}`, 10, 60_000)) {
      return NextResponse.json({ error: 'Demasiadas peticiones' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    const script = body?.script;
    const language = LANGUAGES.has(body?.language) ? body.language : 'es';

    if (!ALLOWED_SCRIPTS.has(script)) {
      return NextResponse.json({ error: 'Script no autorizado' }, { status: 403 });
    }

    const scriptPath = path.join(process.cwd(), script);
    if (!fs.existsSync(scriptPath)) {
      return NextResponse.json({ error: 'Script no encontrado' }, { status: 404 });
    }

    const encoder = new TextEncoder();
    const stream = new TransformStream();
    const writer = stream.writable.getWriter();
    const send = (html) => writer.write(encoder.encode(html)).catch(() => {});

    const child = spawn('bash', [scriptPath, language, '--marks'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });

    // Matar el proceso si se agota el tiempo o el cliente se desconecta
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT_MS);
    req.signal?.addEventListener('abort', () => child.kill('SIGKILL'));

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (data) => send(ansiToHtml(escapeHtml(data))));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (data) => console.error('skynet_system.sh:', data));
    child.on('error', (error) => console.error('No se pudo ejecutar el script:', error));
    child.on('close', async () => {
      clearTimeout(timer);
      await writer.close().catch(() => {});
    });

    return new NextResponse(stream.readable, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Accel-Buffering': 'no', // nginx no debe acumular la secuencia
      },
    });
  } catch (error) {
    console.error('Error al ejecutar el script:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
