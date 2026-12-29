import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { getAuthUser } from '../../../../lib/apiGuard';

// Motor de MediaPipe y sus modelos. Solo estos nombres, así que no hay rutas que escapar.
const WASM = join('node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const FILES = {
    'motor.js': [join(WASM, 'vision_wasm_internal.js'), 'text/javascript; charset=utf-8'],
    'motor.wasm': [join(WASM, 'vision_wasm_internal.wasm'), 'application/wasm'],
    'caras.task': [join('modelos', 'vision', 'caras.task')],
    'manos.task': [join('modelos', 'vision', 'manos.task')],
    'cuerpo.task': [join('modelos', 'vision', 'cuerpo.task')],
    'objetos.tflite': [join('modelos', 'vision', 'objetos.tflite')]
};

export async function GET(request, { params }) {
    const { file } = await params;
    const found = Object.hasOwn(FILES, file) ? FILES[file] : null;
    if (!(await getAuthUser())) return new Response(null, { status: 401 });
    if (!found) return new Response(null, { status: 404 });
    const [path, type = 'application/octet-stream'] = found;
    const full = join(/* turbopackIgnore: true */ process.cwd(), path);
    const info = await stat(full).catch(() => null);
    if (!info?.isFile()) return new Response(null, { status: 404 });
    const headers = { ETag: `"${info.size}-${Math.round(info.mtimeMs)}"`, 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' };
    if (request.headers.get('if-none-match') === headers.ETag) return new Response(null, { status: 304, headers });
    // Next ya comprime el motor al enviarlo; los modelos vienen comprimidos
    return new Response(Readable.toWeb(createReadStream(full)), { headers: { ...headers, 'Content-Length': String(info.size) } });
}
