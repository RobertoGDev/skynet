import { spawn } from 'child_process';
import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { getAuthUser } from '../../../../lib/apiGuard';
import { rateLimit } from '../../../../lib/rateLimit';

const ALLOWED_SCRIPTS = new Set(['skynet_system.sh']);
const RUN_TIMEOUT_MS = 60_000;

const escapeHtml = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Se escapa el HTML ANTES de convertir los códigos ANSI: los códigos ANSI no
// contienen caracteres HTML, así que los <span> generados no quedan escapados.
const ansiToHtml = (text) =>
  text
    .replace(/\u001b\[0;31m/g, '<span style="color:#ff2a2a; text-shadow: 0 0 5px #ff0000;">')
    .replace(/\u001b\[0;32m/g, '<span style="color:#33ff99; text-shadow: 0 0 5px #00cc66;">')
    .replace(/\u001b\[1;33m/g, '<span style="color:#ffcc00; text-shadow: 0 0 5px #ff9900;">')
    .replace(/\u001b\[0;34m/g, '<span style="color:#4d88ff; text-shadow: 0 0 5px #0066ff;">')
    .replace(/\u001b\[0;35m/g, '<span style="color:#ff66cc; text-shadow: 0 0 5px #ff33bb;">')
    .replace(/\u001b\[0;36m/g, '<span style="color:#66ffff; text-shadow: 0 0 5px #00cccc;">')
    .replace(/\u001b\[1;37m/g, '<span style="color:#e6e6e6; text-shadow: 0 0 5px #ffffff;">')
    .replace(/\u001b\[1m/g, '<span style="font-weight:bold; text-shadow: 0 0 2px currentColor;">')
    .replace(/\u001b\[5m/g, '<span style="animation: blink 0.8s infinite; text-shadow: 0 0 8px currentColor;">')
    .replace(/\u001b\[0m/g, '</span>')
    .replace(/\u001b\[\d+(;\d+)*m/g, '</span>');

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

    const child = spawn('bash', [scriptPath, '--silent'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });

    // Matar el proceso si se agota el tiempo o el cliente se desconecta
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT_MS);
    req.signal?.addEventListener('abort', () => child.kill('SIGKILL'));

    child.stdout.on('data', (data) => {
      send(ansiToHtml(escapeHtml(data.toString())));
    });

    child.stderr.on('data', (data) => {
      send(`<span style="color:#ff2a2a; text-shadow: 0 0 5px #ff0000;">${escapeHtml(data.toString())}</span>`);
    });

    child.on('error', (error) => {
      send(`<br><span style="color:#ff2a2a; text-shadow: 0 0 5px #ff0000;">${escapeHtml(error.message)}</span><br>`);
    });

    child.on('close', async (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        send(`<br><span style="color:#ff2a2a; text-shadow: 0 0 5px #ff0000;">El proceso terminó con código ${code}</span><br>`);
      }
      send(`<br><span style="color:#33ff99; text-shadow: 0 0 5px #00cc66;">Sesión iniciada: ${escapeHtml(user.name)} - Terminal list</span><br>`);
      await writer.close().catch(() => {});
    });

    return new NextResponse(stream.readable, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    });
  } catch (error) {
    console.error('Error al ejecutar el script:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
