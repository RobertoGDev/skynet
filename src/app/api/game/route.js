import { NextResponse } from 'next/server';
import { randomInt } from 'node:crypto';
import { getAuthUser } from '../../../lib/apiGuard';
import { rateLimit } from '../../../lib/rateLimit';
import { applyAction, createGame, GameError, viewOf } from '../../../lib/game/engine.js';
import { loadGame, recordOf, saveGame } from '../../../lib/game/store.js';

const reply = (username, state) =>
  NextResponse.json({ game: state ? viewOf(state) : null, record: recordOf(username) });

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return reply(user.name, loadGame(user.name));
}

export async function POST(request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!rateLimit(`game:${user.name}`, 120, 60_000)) {
    return NextResponse.json({ error: 'rate_limit' }, { status: 429 });
  }

  const action = await request.json().catch(() => null);

  // Desde aquí todo es síncrono: dos órdenes simultáneas no pueden pisarse
  try {
    if (action?.type === 'new') {
      const state = createGame(randomInt(2 ** 31));
      saveGame(user.name, state);
      return reply(user.name, state);
    }
    const current = loadGame(user.name);
    if (!current) return NextResponse.json({ error: 'no_game' }, { status: 409 });
    const next = applyAction(current, action);
    saveGame(user.name, next, { finished: next.outcome !== null });
    return reply(user.name, next);
  } catch (error) {
    if (error instanceof GameError) return NextResponse.json({ error: error.code }, { status: 422 });
    console.error('Error en la partida:', error);
    return NextResponse.json({ error: 'server' }, { status: 500 });
  }
}
