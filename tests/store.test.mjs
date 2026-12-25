import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skynet-'));
process.env.SKYNET_GAME_DB = path.join(dir, 'sub', 'games.db');
const { loadGame, saveGame, recordOf } = await import('../src/lib/game/store.js');
const { createGame, viewOf, applyAction } = await import('../src/lib/game/engine.js');
const { describeGame } = await import('../src/lib/game/brief.js');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('guarda y recupera por usuario', () => {
  assert.equal(loadGame('a'), null);
  const g = createGame(4);
  saveGame('a', g);
  assert.deepEqual(loadGame('a'), g);
  assert.equal(loadGame('b'), null);
  assert.equal(recordOf('a').played, 0);
});

test('anota resultados y finales', () => {
  saveGame('a', { ...createGame(4), outcome: 'connor', turn: 9 }, { finished: true });
  saveGame('a', { ...createGame(4), outcome: 'grid', turn: 20 }, { finished: true });
  const r = recordOf('a');
  assert.equal(r.played, 2);
  assert.equal(r.wins, 1);
  assert.equal(r.last, 'grid');
  assert.equal(r.best, 400 + 1000 + 11 * 50);
  assert.deepEqual(r.endings.sort(), ['connor', 'grid']);
});

test('una partida corrupta o antigua se ignora', () => {
  const raw = new Database(process.env.SKYNET_GAME_DB);
  raw.prepare("INSERT INTO games (username, state) VALUES ('c', '{roto'), ('d', '{\"version\":0}')").run();
  raw.close();
  assert.equal(loadGame('c'), null);
  assert.equal(loadGame('d'), null);
});

test('el resumen no revela a Connor hasta que se le localiza', () => {
  const g = createGame(4);
  assert.match(describeGame(viewOf(g), null), /desconoce la posición de Connor/);
  const seen = applyAction(g, { type: 'scan', sector: g.connor });
  assert.match(describeGame(viewOf(seen), null), /Connor está localizado/);
  assert.equal(describeGame(null, { played: 0 }), '');
  for (const outcome of ['connor', 'extermination', 'paradox', 'core', 'grid']) {
    assert.doesNotMatch(describeGame(viewOf({ ...g, outcome }), { played: 1, wins: 0, last: outcome }), /undefined/);
  }
});
