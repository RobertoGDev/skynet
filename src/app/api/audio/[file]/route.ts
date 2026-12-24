import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { getAuthUser } from '../../../../lib/apiGuard';

const AUDIO_DIR = process.env.TTS_AUDIO_DIR || '/var/www/tts/audios';
// Solo nombres generados por el servicio TTS (uuid.wav), sin rutas
const SAFE_NAME = /^[A-Za-z0-9-]+\.(wav|mp3)$/;

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
    try {
        const user = await getAuthUser();
        if (!user) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        const { file } = await params;
        if (!SAFE_NAME.test(file)) {
            return new Response('Not found', { status: 404 });
        }

        const filePath = path.join(AUDIO_DIR, file);
        if (!fs.existsSync(filePath)) {
            return new Response('Not found', { status: 404 });
        }

        const ext = path.extname(filePath);
        const contentType = ext === '.mp3' ? 'audio/mpeg' : 'audio/wav';
        const buffer = fs.readFileSync(filePath);

        return new Response(new Uint8Array(buffer), {
            headers: {
                'Content-Type': contentType,
                'Cache-Control': 'private, max-age=3600',
            },
        });
    } catch (error) {
        console.error('Error al servir audio:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
