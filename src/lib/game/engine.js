// Motor del juego "Guerra Futura". Puro: sin E/S, sin reloj y con azar reproducible.
// El servidor guarda el estado completo; al cliente solo le llega viewOf(state).

export const STATE_VERSION = 1;
export const MAX_TURNS = 20;
export const ORDERS_PER_TURN = 3;
export const CORE = 'sf';
export const COST = { scan: 2, t800: 3, hk: 6, t1000: 9, temporal: 25 };
export const TEMPORAL_MIN_TURN = 6;
export const TEMPORAL_CHANCE = 0.35;
export const T1000_CHANCE = 0.55;
const MAX_BUILD = 10;
const MAX_LOG = 60;
const CORE_BONUS = 6;

export const SECTORS = [
  { id: 'sf', lat: 37.77, lon: -122.42, links: ['la', 'colorado', 'tokyo'] },
  { id: 'la', lat: 34.05, lon: -118.24, links: ['sf', 'colorado', 'mexico'] },
  { id: 'colorado', lat: 38.74, lon: -104.85, links: ['sf', 'la', 'nyc'] },
  { id: 'mexico', lat: 19.43, lon: -99.13, links: ['la', 'nyc'] },
  { id: 'nyc', lat: 40.71, lon: -74.01, links: ['colorado', 'mexico', 'london', 'madrid'] },
  { id: 'london', lat: 51.51, lon: -0.13, links: ['nyc', 'madrid', 'berlin'] },
  { id: 'madrid', lat: 40.42, lon: -3.7, links: ['nyc', 'london', 'berlin'] },
  { id: 'berlin', lat: 52.52, lon: 13.4, links: ['london', 'madrid', 'moscow'] },
  { id: 'moscow', lat: 55.76, lon: 37.62, links: ['berlin', 'tokyo'] },
  { id: 'tokyo', lat: 35.68, lon: 139.65, links: ['moscow', 'sf'] },
];
const LINKS = new Map(SECTORS.map((s) => [s.id, s.links]));

export class GameError extends Error {
  constructor(code) {
    super(code);
    this.name = 'GameError';
    this.code = code;
  }
}

// mulberry32: el estado del generador viaja dentro de la partida
function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rng ^ (state.rng >>> 15), 1 | state.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (state, list) => list[Math.floor(random(state) * list.length)];

function log(state, key, params = {}) {
  state.log.push({ id: state.nextLog++, turn: state.turn, key, ...params });
  if (state.log.length > MAX_LOG) state.log.shift();
}

export function createGame(seed) {
  const own = { sf: [3, 1], colorado: [2, 0], moscow: [2, 0], tokyo: [2, 0] };
  const sectors = {};
  for (const { id } of SECTORS) {
    const units = own[id];
    sectors[id] = units
      ? { owner: 'skynet', t800: units[0], hk: units[1], force: 0, intel: 0 }
      : { owner: 'resistance', t800: 0, hk: 0, force: id === 'la' ? 5 : 3, intel: 0 };
  }
  const state = {
    version: STATE_VERSION,
    rng: seed | 0,
    turn: 1,
    orders: ORDERS_PER_TURN,
    energy: 12,
    connor: 'la',
    temporalUsed: false,
    outcome: null,
    nextLog: 1,
    log: [],
    sectors,
  };
  state.connor = pick(state, ['la', 'mexico', 'nyc', 'madrid']);
  log(state, 'start');
  return state;
}

const owned = (state) => SECTORS.filter((s) => state.sectors[s.id].owner === 'skynet').length;
export const incomeOf = (state) => owned(state) + 4;
const machinePower = (t800, hk) => t800 * 2 + hk * 4;
const humanPower = (state, id) => state.sectors[id].force * 2 + (state.connor === id ? 3 : 0);
const defencePower = (state, id) =>
  machinePower(state.sectors[id].t800, state.sectors[id].hk) + 2 + (id === CORE ? CORE_BONUS : 0);

function finish(state, outcome) {
  state.outcome = outcome;
  log(state, `end_${outcome}`);
}

function checkVictory(state) {
  if (!state.outcome && owned(state) === SECTORS.length) finish(state, 'extermination');
}

function clash(state, attack, defence) {
  const a = attack * (0.75 + random(state) * 0.5);
  const d = defence * (0.75 + random(state) * 0.5);
  return { win: a > d, a, d };
}

function machinesAttack(state, from, to, t800, hk) {
  const target = state.sectors[to];
  const { win, a, d } = clash(state, machinePower(t800, hk), humanPower(state, to));

  if (!win) {
    target.force = Math.max(1, target.force - Math.floor(target.force * 0.6 * (a / d)));
    log(state, 'attack_lost', { from, to, t800, hk });
    return;
  }

  const lossRate = 0.5 * (d / a);
  let left800 = t800 - Math.round(t800 * lossRate);
  const leftHk = hk - Math.round(hk * lossRate);
  if (left800 + leftHk === 0) left800 = 1;
  Object.assign(target, { owner: 'skynet', force: 0, intel: 0, t800: left800, hk: leftHk });
  log(state, 'attack_won', { from, to, t800, hk });

  if (state.connor === to) {
    const escapes = LINKS.get(to).filter((id) => state.sectors[id].owner === 'resistance');
    if (escapes.length === 0) {
      finish(state, 'connor');
      return;
    }
    state.connor = pick(state, escapes);
    log(state, 'connor_fled', { to });
  }
}

function humansAttack(state, from, to) {
  const source = state.sectors[from];
  const target = state.sectors[to];
  const { win, a, d } = clash(state, humanPower(state, from), defencePower(state, to));
  const sent = source.force - 1;
  source.force = 1;

  if (!win) {
    const lossRate = 0.5 * (a / d);
    target.t800 -= Math.round(target.t800 * lossRate);
    target.hk -= Math.round(target.hk * lossRate);
    log(state, 'raid_held', { from, to });
    return;
  }

  const survivors = Math.max(1, sent - Math.round(sent * 0.5 * (d / a)));
  Object.assign(target, { owner: 'resistance', force: survivors, t800: 0, hk: 0, intel: 1 });
  log(state, 'raid_lost', { from, to });
  if (to === CORE) finish(state, 'core');
}

function resistancePhase(state) {
  const near = LINKS.get(state.connor).filter((id) => state.sectors[id].owner === 'resistance');
  if (near.length > 0 && random(state) < 0.4) state.connor = pick(state, near);

  for (const { id } of SECTORS) {
    const s = state.sectors[id];
    if (s.owner !== 'resistance') continue;
    const cap = state.connor === id ? 9 : 6;
    s.force = Math.max(s.force, Math.min(cap, s.force + (state.connor === id ? 2 : 1)));
  }

  const raids = state.turn > MAX_TURNS / 2 ? 2 : 1;
  for (let i = 0; i < raids && !state.outcome; i++) {
    let best = null;
    for (const { id, links } of SECTORS) {
      if (state.sectors[id].owner !== 'resistance' || state.sectors[id].force < 4) continue;
      for (const to of links) {
        if (state.sectors[to].owner !== 'skynet') continue;
        const ratio = humanPower(state, id) / defencePower(state, to);
        if (!best || ratio > best.ratio) best = { from: id, to, ratio };
      }
    }
    if (best && best.ratio > 0.75) humansAttack(state, best.from, best.to);
  }
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

function sectorOf(state, id) {
  if (typeof id !== 'string' || !LINKS.has(id)) throw new GameError('bad_sector');
  return state.sectors[id];
}

function spend(state, energy) {
  if (state.orders < 1) throw new GameError('no_orders');
  if (state.energy < energy) throw new GameError('no_energy');
  state.orders -= 1;
  state.energy -= energy;
}

const ACTIONS = {
  scan(state, { sector }) {
    const s = sectorOf(state, sector);
    if (s.owner === 'skynet') throw new GameError('own_sector');
    spend(state, COST.scan);
    s.intel = 2;
    log(state, state.connor === sector ? 'scan_connor' : 'scan', { to: sector, force: s.force });
  },

  build(state, { sector, unit, count }) {
    const s = sectorOf(state, sector);
    if (s.owner !== 'skynet') throw new GameError('not_yours');
    if (unit !== 't800' && unit !== 'hk') throw new GameError('bad_unit');
    if (!isCount(count) || count < 1 || count > MAX_BUILD) throw new GameError('bad_count');
    spend(state, COST[unit] * count);
    s[unit] += count;
    log(state, 'build', { to: sector, unit, count });
  },

  move(state, { from, to, t800, hk }) {
    const source = sectorOf(state, from);
    const target = sectorOf(state, to);
    if (source.owner !== 'skynet') throw new GameError('not_yours');
    if (!LINKS.get(from).includes(to)) throw new GameError('not_adjacent');
    if (!isCount(t800) || !isCount(hk) || t800 + hk === 0) throw new GameError('bad_count');
    if (t800 > source.t800 || hk > source.hk) throw new GameError('no_units');
    spend(state, 0);
    source.t800 -= t800;
    source.hk -= hk;
    if (target.owner === 'skynet') {
      target.t800 += t800;
      target.hk += hk;
      log(state, 'move', { from, to, t800, hk });
    } else {
      machinesAttack(state, from, to, t800, hk);
    }
  },

  t1000(state, { sector }) {
    const s = sectorOf(state, sector);
    if (s.owner === 'skynet') throw new GameError('own_sector');
    if (s.intel < 1) throw new GameError('no_intel');
    spend(state, COST.t1000);
    if (state.connor === sector && random(state) < T1000_CHANCE) {
      log(state, 't1000_kill', { to: sector });
      finish(state, 'connor');
      return;
    }
    s.force = Math.max(1, s.force - 2);
    log(state, state.connor === sector ? 't1000_miss' : 't1000_sabotage', { to: sector });
  },

  temporal(state) {
    if (state.temporalUsed) throw new GameError('temporal_used');
    if (state.turn < TEMPORAL_MIN_TURN) throw new GameError('temporal_early');
    spend(state, COST.temporal);
    state.temporalUsed = true;
    if (random(state) < TEMPORAL_CHANCE) {
      finish(state, 'paradox');
      return;
    }
    // Como en la saga: la resistencia responde enviando a su propio protector
    state.sectors[state.connor].force += 3;
    log(state, 'temporal_failed');
  },

  endTurn(state) {
    resistancePhase(state);
    if (state.outcome) return;
    for (const { id } of SECTORS) {
      const s = state.sectors[id];
      if (s.intel > 0) s.intel -= 1;
    }
    if (state.turn >= MAX_TURNS) {
      finish(state, 'grid');
      return;
    }
    state.energy += incomeOf(state);
    state.turn += 1;
    state.orders = ORDERS_PER_TURN;
    log(state, 'turn', { energy: incomeOf(state) });
  },
};

// Devuelve un estado nuevo; si la orden no es válida lanza GameError y no cambia nada.
export function applyAction(state, action) {
  if (state.outcome) throw new GameError('game_over');
  const type = action?.type;
  if (typeof type !== 'string' || !Object.hasOwn(ACTIONS, type)) throw new GameError('bad_action');
  const next = structuredClone(state);
  ACTIONS[type](next, action);
  checkVictory(next);
  return next;
}

export const isVictory = (outcome) => ['connor', 'extermination', 'paradox'].includes(outcome);

export function scoreOf(state) {
  return owned(state) * 100 + (isVictory(state.outcome) ? 1000 + (MAX_TURNS - state.turn) * 50 : 0);
}

// Lo que Skynet sabe: sin semilla, y con los sectores sin explorar ocultos.
export function viewOf(state) {
  const over = state.outcome !== null;
  return {
    turn: state.turn,
    maxTurns: MAX_TURNS,
    orders: state.orders,
    energy: state.energy,
    income: incomeOf(state),
    temporalUsed: state.temporalUsed,
    outcome: state.outcome,
    score: over ? scoreOf(state) : null,
    log: state.log,
    sectors: SECTORS.map(({ id, lat, lon, links }) => {
      const s = state.sectors[id];
      const seen = over || s.owner === 'skynet' || s.intel > 0;
      return {
        id, lat, lon, links,
        owner: s.owner,
        t800: s.t800,
        hk: s.hk,
        intel: s.intel,
        force: seen ? s.force : null,
        connor: seen && s.owner === 'resistance' && state.connor === id,
      };
    }),
  };
}

export function isValidState(state) {
  return Boolean(
    state && state.version === STATE_VERSION && state.sectors && Array.isArray(state.log) &&
      SECTORS.every(({ id }) => state.sectors[id])
  );
}
