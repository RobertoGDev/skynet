import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aliasFor } from '../src/lib/alias.js';

test('el alias es estable, distinto por cuenta y no revela el identificador', () => {
    assert.equal(aliasFor('123', 's'), aliasFor('123', 's'));
    assert.notEqual(aliasFor('123', 's'), aliasFor('124', 's'));
    assert.notEqual(aliasFor('123', 's'), aliasFor('123', 'otro'));
    assert.match(aliasFor('123456789', 's'), /^recluta-[0-9a-f]{10}$/);
});
