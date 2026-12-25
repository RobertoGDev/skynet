import test from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, MAX_UNITS, PENALTY, PHASES, TIME, childrenOf, distance, login, newRescue, openCell, tick, visit } from '../src/lib/rescue/engine.js';

const idOf = (g, name) => g.nodes.find((n) => n.name === name).id;
const go = (g, name) => visit(g, idOf(g, name));

test('se puede rescatar a Kyle siguiendo las pistas, en cien partidas', () => {
    for (let i = 0; i < 100; i++) {
        let g = newRescue();
        assert.equal(g.prisoners.length, CELLS);
        assert.equal(new Set(g.prisoners.map((p) => p.cell)).size, CELLS);
        assert.ok(g.prisoners.every((p) => p.name));
        g = go(g, 'nota_del_guardia.txt');
        const words = g.login.password.split('-');
        assert.ok(words.every((w) => g.login.note.es.includes(w) && g.login.note.en.includes(w)), 'la nota contiene la clave');
        g = login(go(g, 'Acceso_terminal.sh'), g.login.password.toLowerCase());
        assert.equal(g.phase, 1);
        g = go(g, 'registro_presos.db');
        const cell = g.prisoners.find((p) => p.name === 'Reese, K.').cell;
        g = go(g, 'codigo_apertura.key');
        assert.equal(g.phase, 3);
        g = openCell(go(g, 'bloque_celdas.sh'), cell, g.code);
        assert.equal(g.outcome, 'won');
        assert.equal(g.units, 0);
    }
});
test('cada fallo libera un T-808 y quita tiempo; al tercero se pierde', () => {
    let g = go(newRescue(), 'Acceso_terminal.sh');
    for (let i = 1; i <= MAX_UNITS; i++) {
        g = login(g, 'mal');
        assert.equal(g.units, i);
        assert.equal(g.left, TIME - PENALTY * i);
        assert.equal(g.outcome, i === MAX_UNITS ? 'lost' : null);
    }
    assert.equal(visit(g, 'sistema'), g, 'terminada la partida nada cambia');
});
test('sin pasar el acceso no se abren los archivos de prisiones', () => {
    const g = go(newRescue(), 'registro_presos.db');
    assert.equal(g.open, 'locked');
    assert.equal(g.phase, 0);
});
test('el código encontrado antes de tiempo no rompe el orden de las fases', () => {
    let g = newRescue();
    g = login(go(g, 'Acceso_terminal.sh'), g.login.password);
    g = go(g, 'codigo_apertura.key');
    assert.equal(g.phase, 1);
    g = go(g, 'registro_presos.db');
    assert.equal(g.phase, 2);
});
test('al acabar el tiempo llega el apocalipsis', () => assert.equal(tick(newRescue(), TIME).outcome, 'lost'));
test('la red es enorme y el sonar mide bien', () => {
    const g = newRescue();
    assert.ok(g.nodes.length > 85, `${g.nodes.length} nodos`);
    assert.equal(childrenOf(g, 'skynet').length, 7);
    assert.equal(distance(g, idOf(g, PHASES[0].target)), 0);
    assert.equal(distance(g, 'skynet'), 3);
});
