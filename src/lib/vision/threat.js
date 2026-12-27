import { SIGNS } from './catalog.js';

// Enfado de Skynet (0-100). Una señal cuenta al mantenerla y no vuelve a contar hasta soltarla.
export const LEVELS = ['calm', 'watch', 'hostile', 'terminate'];
const STEPS = [15, 42, 75];
const GRACE = 450; // ms que puede perderse la detección sin soltar el gesto
const REST = 900; // ms sin verlo para que repetirlo cuente como otro

export const newThreat = () => ({ anger: 0, seen: {}, times: {}, insults: 0 });
export const levelOf = (anger) => LEVELS[STEPS.filter((step) => anger >= step).length];

export function step(state, ids, now, ms) {
    const seen = { ...state.seen }, times = { ...state.times }, events = [];
    let { anger, insults } = state;
    for (const id of new Set(ids)) {
        const rule = SIGNS[id];
        if (!rule) continue;
        const old = seen[id];
        const mark = old && now - old.last < (old.fired ? REST : GRACE) ? { ...old, last: now } : { since: now, last: now, fired: false };
        if (!mark.fired && now - mark.since >= (rule.hold ?? 450)) {
            mark.fired = true;
            const count = (times[id] = (times[id] ?? 0) + 1);
            if (rule.force > 0) insults++;
            // Reincidir enfada más; los gestos amables calman siempre lo mismo
            anger += rule.force > 0 ? rule.force * (1 + Math.min(count - 1, 3) * 0.35) : rule.force;
            events.push({ id, count, force: rule.force });
        } else if (mark.fired) anger += (rule.force * 0.12 * ms) / 1000;
        seen[id] = mark;
    }
    const provoked = [...new Set(ids)].some((id) => SIGNS[id]?.force > 0);
    if (!provoked) anger -= (2.2 * ms) / 1000;
    anger = Math.max(0, Math.min(100, anger));
    return { state: { anger, seen, times, insults }, events, level: levelOf(anger) };
}
