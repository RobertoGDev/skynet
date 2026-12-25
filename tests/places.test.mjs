import test from 'node:test';
import assert from 'node:assert/strict';
import { nearby } from '../src/lib/places.js';

const zones = { Madrid: [40.42, -3.7], Sevilla: [37.39, -5.99], 'Buenos Aires': [-34.6, -58.38], Reikiavik: [64.14, -21.9], Fiyi: [-18.12, 178.45] };

for (const [name, [lat, lon]] of Object.entries(zones)) {
    test(`las poblaciones de ${name} están cerca de verdad`, () => {
        const places = nearby(lat, lon);
        assert.ok(places.length >= 5, `${places.length} poblaciones`);
        assert.ok(places.every((p) => p.km <= 600));
        assert.ok(places[0].km < 20);
        assert.equal(new Set(places.map((p) => p.name)).size, places.length);
        assert.ok(!places.some((p) => /Los Angeles|Moscow|New York|City Cent/i.test(p.name)));
    });
}

test('en una ciudad todo queda a menos de 45 km', () => {
    assert.equal(nearby(40.42, -3.7)[0].name, 'Madrid');
    assert.ok(nearby(40.42, -3.7).every((p) => p.km <= 45));
});
test('en mitad del océano no inventa lugares', () => assert.deepEqual(nearby(-48, -123), []));
