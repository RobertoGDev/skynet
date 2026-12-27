import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { getAuthUser } from '../../../lib/apiGuard';

export const dynamic = 'force-dynamic';

const PARTS = { t800: 'piezas.glb', t600: 't600.glb', tx: 'tx.glb' };
// Modelo 3D que aporta el usuario; ?piezas=t800|t600|tx da las sueltas del juego de Montaje, ?busto=1
// solo cabeza y hombros e ?iconos=1 las versiones ligeras. Se lee en cada visita: basta con copiar el archivo.
// Las unidades que solo salen en el Montaje piden sesión: sus archivos no son de libre descarga.
const denied = async (request) => ['t600', 'tx'].includes(new URL(request.url).searchParams.get('piezas')) && !(await getAuthUser());
async function find(request) {
    const query = new URL(request.url).searchParams;
    const names = query.has('piezas') ? [PARTS[query.get('piezas')] ?? PARTS.t800] : query.has('iconos') ? ['iconos.glb'] : query.has('busto') ? ['busto.glb', 'terminator.glb'] : ['terminator.glb'];
    for (const name of names) {
        const file = join(process.cwd(), 'modelos', name);
        const info = await stat(file).catch(() => null);
        if (info?.isFile()) return { file, info };
    }
    return null;
}
export async function HEAD(request) {
    if (await denied(request)) return new Response(null, { status: 401 });
    return new Response(null, { status: (await find(request)) ? 200 : 204 });
}
export async function GET(request) {
    if (await denied(request)) return new Response(null, { status: 401 });
    const found = await find(request);
    if (!found) return new Response(null, { status: 204 });
    const { file, info } = found;
    const headers = { ETag: `"${info.size}-${Math.round(info.mtimeMs)}"`, 'Cache-Control': 'no-cache' };
    if (request.headers.get('if-none-match') === headers.ETag) return new Response(null, { status: 304, headers });
    return new Response(Readable.toWeb(createReadStream(file)), {
        headers: { ...headers, 'Content-Type': 'model/gltf-binary', 'Content-Length': String(info.size) }
    });
}
