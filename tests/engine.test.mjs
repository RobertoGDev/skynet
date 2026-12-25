import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction, createGame, isVictory, isValidState, viewOf, SECTORS, COST, MAX_TURNS, ORDERS_PER_TURN,
} from '../src/lib/game/engine.js';

const fails = (state, action, code) =>
  assert.throws(() => applyAction(state, action), (e) => e.name === 'GameError' && e.code === code);

test('los enlaces del mapa son simétricos', () => {
  const byId = new Map(SECTORS.map((s) => [s.id, s]));
  for (const s of SECTORS) for (const l of s.links) assert.ok(byId.get(l).links.includes(s.id), `${s.id}-${l}`);
});

test('la misma semilla da la misma partida y no se modifica el estado de entrada', () => {
  const a = createGame(7);
  const copy = structuredClone(a);
  const one = applyAction(a, { type: 'endTurn' });
  assert.deepEqual(a, copy);
  assert.deepEqual(one, applyAction(createGame(7), { type: 'endTurn' }));
});

test('la vista no filtra semilla, fuerza oculta ni posición de Connor', () => {
  for (let seed = 0; seed < 30; seed++) {
    const state = createGame(seed);
    const view = viewOf(state);
    assert.ok(!('rng' in view) && !('connor' in view));
    for (const s of view.sectors.filter((x) => x.owner === 'resistance')) {
      assert.equal(s.force, null);
      assert.equal(s.connor, false);
    }
    const seen = viewOf(applyAction(state, { type: 'scan', sector: state.connor }));
    assert.equal(seen.sectors.find((s) => s.id === state.connor).connor, true);
  }
});

test('rechaza cantidades y objetivos no válidos sin gastar nada', () => {
  const g = createGame(1);
  for (const count of [0, -1, 1.5, '2', NaN, 11, null]) fails(g, { type: 'build', sector: 'sf', unit: 't800', count }, 'bad_count');
  fails(g, { type: 'build', sector: 'sf', unit: 'force', count: 1 }, 'bad_unit');
  fails(g, { type: 'build', sector: 'la', unit: 't800', count: 1 }, 'not_yours');
  fails(g, { type: 'build', sector: 'sf', unit: 't800', count: 10 }, 'no_energy');
  fails(g, { type: 'move', from: 'sf', to: 'la', t800: -1, hk: 2 }, 'bad_count');
  fails(g, { type: 'move', from: 'sf', to: 'la', t800: 99, hk: 0 }, 'no_units');
  fails(g, { type: 'move', from: 'sf', to: 'madrid', t800: 1, hk: 0 }, 'not_adjacent');
  fails(g, { type: 'scan', sector: '__proto__' }, 'bad_sector');
  fails(g, { type: 'constructor' }, 'bad_action');
  fails(g, null, 'bad_action');
  fails(g, { type: 't1000', sector: 'la' }, 'no_intel');
  fails(g, { type: 'temporal' }, 'temporal_early');
});

test('las órdenes se agotan y vuelven con el turno', () => {
  let g = createGame(3);
  for (let i = 0; i < ORDERS_PER_TURN; i++) g = applyAction(g, { type: 'scan', sector: 'la' });
  assert.equal(g.energy, 12 - COST.scan * ORDERS_PER_TURN);
  fails(g, { type: 'scan', sector: 'la' }, 'no_orders');
  g = applyAction(g, { type: 'endTurn' });
  assert.equal(g.orders, ORDERS_PER_TURN);
  assert.equal(g.turn, 2);
});

test('Connor muere si su sector cae y no tiene salida', () => {
  const g = createGame(5);
  g.connor = 'mexico';
  for (const id of ['la', 'nyc']) Object.assign(g.sectors[id], { owner: 'skynet', force: 0, t800: 40 });
  const end = applyAction(g, { type: 'move', from: 'la', to: 'mexico', t800: 40, hk: 0 });
  assert.equal(end.outcome, 'connor');
  fails(end, { type: 'endTurn' }, 'game_over');
});

test('Connor huye si queda un sector vecino', () => {
  const g = createGame(5);
  g.connor = 'mexico';
  Object.assign(g.sectors.la, { owner: 'skynet', force: 0, t800: 40 });
  const next = applyAction(g, { type: 'move', from: 'la', to: 'mexico', t800: 40, hk: 0 });
  assert.equal(next.outcome, null);
  assert.equal(next.connor, 'nyc');
});

test('perder San Francisco es la derrota', () => {
  const g = createGame(2);
  Object.assign(g.sectors.sf, { t800: 0, hk: 0 });
  g.sectors.colorado.t800 = 20;
  g.sectors.la.force = 60;
  assert.equal(applyAction(g, { type: 'endTurn' }).outcome, 'core');
});

test('el desplazamiento temporal solo se usa una vez', () => {
  const outcomes = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const g = { ...createGame(seed), turn: 8, energy: 60 };
    const next = applyAction(g, { type: 'temporal' });
    outcomes.add(next.outcome);
    if (!next.outcome) fails(next, { type: 'temporal' }, 'temporal_used');
  }
  assert.deepEqual([...outcomes].sort(), [null, 'paradox'].sort());
});

test('detecta estados guardados no válidos', () => {
  assert.equal(isValidState(createGame(1)), true);
  for (const bad of [null, {}, { version: 0 }, { ...createGame(1), sectors: {} }]) assert.equal(isValidState(bad), false);
});

// Jugador sencillo: refuerza el frente y ataca cuando su fuerza supera la estimada.
function playBot(seed) {
  let g = createGame(seed);
  while (!g.outcome) {
    for (let guard = 0; guard < 3 && g.orders > 0 && !g.outcome; guard++) {
      const v = viewOf(g);
      const at = new Map(v.sectors.map((s) => [s.id, s]));
      const fronts = v.sectors.filter((s) => s.owner === 'skynet' && s.links.some((l) => at.get(l).owner === 'resistance'));
      const power = (s) => s.t800 * 2 + s.hk * 4;
      const main = fronts.sort((a, b) => power(b) - power(a))[0];
      const target = main.links.map((l) => at.get(l)).filter((s) => s.owner === 'resistance')
        .sort((a, b) => (a.force ?? 5) - (b.force ?? 5))[0];
      const keep = main.id === 'sf' ? 2 : 0;
      const units = Math.floor(v.energy / COST.t800);
      if ((main.t800 - keep) * 2 + main.hk * 4 > (target.force ?? 5) * 2.4 + 2) {
        g = applyAction(g, { type: 'move', from: main.id, to: target.id, t800: main.t800 - keep, hk: main.hk });
      } else if (units > 0) {
        g = applyAction(g, { type: 'build', sector: main.id, unit: 't800', count: Math.min(10, units) });
      } else break;
    }
    if (!g.outcome) g = applyAction(g, { type: 'endTurn' });
    for (const s of Object.values(g.sectors)) {
      assert.ok(s.t800 >= 0 && s.hk >= 0 && s.force >= 0);
      assert.equal(s.owner === 'skynet' ? s.force : s.t800 + s.hk, 0);
    }
    assert.ok(g.energy >= 0 && g.turn <= MAX_TURNS);
    if (!g.outcome) assert.equal(g.sectors[g.connor].owner, 'resistance');
  }
  return g;
}

test('equilibrio: jugar bien se nota y no jugar siempre pierde', () => {
  const N = 400;
  let wins = 0;
  let turns = 0;
  const ends = {};
  for (let seed = 1; seed <= N; seed++) {
    const g = playBot(seed);
    ends[g.outcome] = (ends[g.outcome] ?? 0) + 1;
    turns += g.turn;
    if (isVictory(g.outcome)) wins++;
    let idle = createGame(seed);
    while (!idle.outcome) idle = applyAction(idle, { type: 'endTurn' });
    assert.ok(!isVictory(idle.outcome));
  }
  console.log('bot sencillo:', ((wins / N) * 100).toFixed(0) + '% victorias', ends, 'turnos', (turns / N).toFixed(1));
  assert.ok(wins / N > 0.25 && wins / N < 0.65, `victorias ${wins}/${N}`);
});
