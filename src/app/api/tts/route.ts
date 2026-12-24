import { NextResponse } from 'next/server';
import { getAuthUser } from '../../../lib/apiGuard';
import { rateLimit } from '../../../lib/rateLimit';

const ALLOWED_VOICES = ['default', 'roberto'];
const MAX_TEXT_CHARS = 500;

export async function POST(req: Request) {
    try {
        const user = await getAuthUser();
        if (!user) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        if (!rateLimit(`tts:${user.name}`, 10, 60_000)) {
            return NextResponse.json({ error: 'Demasiadas peticiones' }, { status: 429 });
        }

        const body = await req.json().catch(() => null);
        const text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT_CHARS) : '';
        if (!text) {
            return NextResponse.json({ error: 'Texto no válido' }, { status: 400 });
        }

        // El cliente envía 'female'; si la voz no está en la lista se usa la voz por defecto
        const voice = ALLOWED_VOICES.includes(body?.voice) ? body.voice : 'default';

        // El servicio TTS espera text y voice como parámetros de consulta
        const url = new URL(process.env.URL_TTS || 'http://localhost:8003/tts');
        url.searchParams.set('text', text);
        url.searchParams.set('voice', voice);

        const res = await fetch(url, {
            method: 'POST',
            signal: AbortSignal.timeout(120_000),
        });

        if (!res.ok) {
            return NextResponse.json({ error: 'Servicio TTS no disponible' }, { status: 502 });
        }

        // Devuelve { file, url } en la raíz, como espera el cliente
        const data = await res.json();
        return NextResponse.json({
            file: data.file,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Error al procesar TTS:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
