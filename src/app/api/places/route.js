import { NextResponse } from 'next/server';
import { getAuthUser } from '../../../lib/apiGuard';
import { nearby } from '../../../lib/places.js';

// Poblaciones reales alrededor de una coordenada. Todo se resuelve en local:
// la ubicación no sale de este servidor.
export async function GET(request) {
    if (!(await getAuthUser())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const lat = params.has('lat') ? Number(params.get('lat')) : NaN;
    const lon = params.has('lon') ? Number(params.get('lon')) : NaN;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return NextResponse.json({ error: 'Coordenadas no válidas' }, { status: 400 });
    return NextResponse.json({ places: nearby(lat, lon) });
}
