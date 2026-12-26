import { NextResponse } from 'next/server';
import { getAuthUser } from '../../../lib/apiGuard';
import { rateLimit } from '../../../lib/rateLimit';
import { plain } from '../../../lib/speech.js';

const ALLOWED_VOICES = ['default', 'female'];
const MAX_TEXT_CHARS = 1500;

export async function POST(req: Request) {
    try {
        const user = await getAuthUser();
        if (!user) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        if (!rateLimit(`tts:${user.name}`, 40, 60_000)) {
            return NextResponse.json({ error: 'Demasiadas peticiones' }, { status: 429 });
        }

        const body = await req.json().catch(() => null);
        const text = typeof body?.text === 'string' ? plain(body.text.slice(0, MAX_TEXT_CHARS)) : '';
        if (!text) {
            return NextResponse.json({ error: 'Texto no válido' }, { status: 400 });
        }

        // El cliente envía 'female'; si la voz no está permitida se usa la voz por defecto
        const voice = ALLOWED_VOICES.includes(body?.voice) ? body.voice : 'default';

        // Servicio local con Kokoro (tts-backend). Espera text, voice y mood como parámetros de consulta
        const url = new URL(process.env.URL_TTS || 'http://localhost:8003/tts');
        url.searchParams.set('text', text);
        url.searchParams.set('voice', voice);
        // Del 1 (fría) al 5 (furiosa)
        url.searchParams.set('mood', String(Math.min(5, Math.max(1, Math.round(Number(body?.mood)) || 1))));

        const res = await fetch(url, {
            method: 'POST',
            signal: AbortSignal.timeout(120_000),
        });

        if (!res.ok) {
            return NextResponse.json({ error: 'Servicio TTS no disponible' }, { status: 502 });
        }

        // El servicio devuelve { file, url }; el cliente espera data.file en la raíz
        const data = await res.json();
        if (typeof data?.file !== 'string') {
            return NextResponse.json({ error: 'Respuesta TTS no válida' }, { status: 502 });
        }

        return NextResponse.json({
            file: data.file,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Error al procesar TTS:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
