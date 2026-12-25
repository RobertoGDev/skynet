import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';

export const dynamic = 'force-dynamic';

// Modelo 3D que aporta el usuario; ?piezas=1 da las sueltas del juego de Montaje. Se lee en cada visita: basta con copiar el archivo.
export async function GET(request) {
    const file = join(process.cwd(), 'modelos', new URL(request.url).searchParams.has('piezas') ? 'piezas.glb' : 'terminator.glb');
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return new Response(null, { status: 204 });
    const headers = { ETag: `"${info.size}-${Math.round(info.mtimeMs)}"`, 'Cache-Control': 'no-cache' };
    if (request.headers.get('if-none-match') === headers.ETag) return new Response(null, { status: 304, headers });
    return new Response(Readable.toWeb(createReadStream(file)), {
        headers: { ...headers, 'Content-Type': 'model/gltf-binary', 'Content-Length': String(info.size) }
    });
}
