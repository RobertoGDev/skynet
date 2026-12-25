import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { isValidState, isVictory, scoreOf } from './engine.js';

// Base de datos propia: la de usuarios está versionada en git y no debe cambiar al jugar.
let db;
function open() {
  if (db) return db;
  const file = process.env.SKYNET_GAME_DB || path.join(process.cwd(), 'data', 'skynet_games.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS games (
      username TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      outcome TEXT NOT NULL,
      turns INTEGER NOT NULL,
      score INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS results_by_user ON results (username);
  `);
  return db;
}

// null si no hay partida o si la guardada no es legible con esta versión del motor
export function loadGame(username) {
  const row = open().prepare('SELECT state FROM games WHERE username = ?').get(username);
  if (!row) return null;
  try {
    const state = JSON.parse(row.state);
    return isValidState(state) ? state : null;
  } catch {
    return null;
  }
}

// Guarda la partida y, si acaba de terminar, anota el resultado en la misma transacción.
export function saveGame(username, state, { finished = false } = {}) {
  const conn = open();
  conn.transaction(() => {
    conn
      .prepare(`INSERT INTO games (username, state) VALUES (?, ?)
        ON CONFLICT(username) DO UPDATE SET state = excluded.state, updated_at = CURRENT_TIMESTAMP`)
      .run(username, JSON.stringify(state));
    if (finished) {
      conn
        .prepare('INSERT INTO results (username, outcome, turns, score) VALUES (?, ?, ?, ?)')
        .run(username, state.outcome, state.turn, scoreOf(state));
    }
  })();
}

export function recordOf(username) {
  const rows = open()
    .prepare('SELECT outcome, score FROM results WHERE username = ? ORDER BY id DESC')
    .all(username);
  return {
    played: rows.length,
    wins: rows.filter((r) => isVictory(r.outcome)).length,
    best: rows.reduce((max, r) => Math.max(max, r.score), 0),
    last: rows[0]?.outcome ?? null,
    endings: [...new Set(rows.map((r) => r.outcome))],
  };
}
