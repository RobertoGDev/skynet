import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STEPS, UI } from '../src/app/tutorial/text.js';

test('cada paso tiene título y texto en los dos idiomas', () => {
    for (const steps of Object.values(STEPS)) for (const step of steps) for (const lang of ['es', 'en']) assert.ok(step[lang]?.length === 2 && step[lang].every(Boolean));
    for (const lang of ['es', 'en']) assert.deepEqual(Object.keys(UI[lang].still).sort(), Object.keys(STEPS).sort());
});

test('cada zona que ilumina el tutorial existe en su juego', () => {
    for (const [game, steps] of Object.entries(STEPS)) {
        const page = readFileSync(new URL(`../src/app/${game}/page.jsx`, import.meta.url), 'utf8');
        for (const { on } of steps) if (on) assert.ok(page.includes(`data-tour="${on}"`), `${game}: ${on}`);
    }
});
