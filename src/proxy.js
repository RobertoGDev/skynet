import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { listed } from './lib/listed';

// Página en pruebas: para el resto responde igual que una dirección que no existe.
// Se decide aquí porque, una vez empezada la página, el código de respuesta ya ha salido.
// Se pide la página de error en vez de redirigir a ella: la redirección deja una cabecera que lo delata.
export async function proxy(request) {
    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
    if (listed(process.env.SKYNET_VISION, token?.name)) return NextResponse.next();
    const missing = await fetch(`http://127.0.0.1:${process.env.PORT || 3010}/no-existe`).catch(() => null);
    const headers = new Headers(missing?.headers);
    for (const name of ['connection', 'content-encoding', 'content-length', 'date', 'keep-alive', 'transfer-encoding']) headers.delete(name);
    return new Response(missing?.body ?? null, { status: 404, headers });
}
export const config = { matcher: ['/vision', '/vision/:path*'] };
