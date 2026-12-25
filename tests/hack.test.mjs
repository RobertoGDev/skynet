import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, complete, modelCommand, newGame, run, tick } from '../src/lib/hack/engine.js';

const play = (state, ...lines) => lines.reduce((s, line) => run(s, line).state, state);

for (const role of ['skynet', 'resistance']) {
    test(`${role}: seguir al tutor lleva a la victoria`, () => {
        let state = newGame(role);
        for (let i = 0; i < 60 && !state.outcome; i++) {
            const { state: next, fx } = run(state, modelCommand(state));
            assert.ok(!fx.includes('error'), `falla «${modelCommand(state)}» en la misión ${state.mission}`);
            state = next;
        }
        assert.equal(state.outcome, 'won');
        assert.equal(state.errors, 0);
    });
    test(`${role}: hay tiempo de sobra para un principiante`, () => {
        // Un minuto por misión sin tocar nada no puede acabar la partida en las primeras seis
        assert.equal(tick(newGame(role), 9 * 60).outcome, null);
        assert.equal(tick(newGame(role), 12 * 60).outcome, 'lost');
    });
    test(`${role}: todas las misiones enseñan algo en los dos idiomas`, () => {
        for (const m of MISSIONS[role]) for (const lang of ['es', 'en']) assert.ok(m.goal[lang] && m.teach[lang]);
    });
}
test('la entrada rara no rompe la consola', () => {
    for (const line of ['', '   ', 'cat', 'cat __proto__', 'ssh constructor', 'kill', 'decrypt', 'decrypt codigo.enc x', 'deploy toString', 'scan __proto__', '<b>', 'firewall block', 'passwd']) {
        for (const base of [newGame('skynet'), play(newGame('skynet'), 'ssh satelite', 'admin'), play(newGame('resistance'), 'ssh silo 8022', 'crystalpeak')]) {
            const { out } = run(base, line);
            out.forEach((o) => assert.ok(typeof o.text === 'string' || typeof o.text.es === 'string', `${line}: ${JSON.stringify(o)}`));
        }
    }
});
test('una clave mala sube el rastreo y no abre la sesión', () => {
    const s = play(newGame('skynet'), 'ssh satelite', '1234');
    assert.equal(s.host, 'local');
    assert.ok(s.trace > 0);
});
test('la resistencia no puede lanzar misiles ni romper la central', () => {
    const s = play(newGame('resistance'), 'ssh central', 'turbina1997', 'kill 204', 'ssh silo 8022', 'crystalpeak', 'decrypt codigo.enc 3', 'launch AMANECER');
    assert.equal(s.launched, false);
    assert.equal(s.blackout, false);
});
test('no se puede lanzar adivinando: hay que descifrar', () => assert.equal(play(newGame('skynet'), 'ssh silo 8022', 'crystalpeak', 'launch AMANECER').launched, false));
test('la clave nueva del satélite sustituye a la de fábrica', () => {
    const s = play(newGame('resistance'), 'ssh satelite', 'admin', 'passwd no-hay-destino-84', 'exit');
    assert.equal(play(s, 'ssh satelite', 'admin').host, 'local');
    assert.equal(play(s, 'ssh satelite', 'no-hay-destino-84').host, 'satelite');
});
test('el tabulador completa órdenes, máquinas y archivos', () => {
    const s = play(newGame('skynet'), 'ssh satelite', 'admin');
    assert.equal(complete(s, 'de'), 'deploy');
    assert.equal(complete(s, 'ssh ce'), 'ssh central');
    assert.equal(complete(s, 'cat cl'), 'cat claves.txt');
    assert.equal(complete(s, 'zz'), 'zz');
});
