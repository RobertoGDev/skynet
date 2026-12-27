import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, randomBytes } from 'node:crypto';
import { HEAD, header, unpack } from '../src/lib/pack.js';

const seal = (data) => {
    const { head, key, counter } = header(randomBytes(HEAD));
    return Uint8Array.from(Buffer.concat([head, createCipheriv('aes-256-ctr', key, counter).update(data)])).buffer;
};
test('el modelo cifrado se recupera entero', async () => {
    const data = randomBytes(300_001), sealed = seal(data);
    assert.equal(sealed.byteLength, data.length + HEAD);
    assert.ok(data.equals(Buffer.from(await unpack(sealed))));
});
test('no viaja como un GLB reconocible', () => assert.ok(!Buffer.from(seal(Buffer.concat([Buffer.from('glTF'), Buffer.alloc(64)]))).includes('glTF')));
test('se rechaza un archivo que no es del formato', () => assert.rejects(unpack(Uint8Array.from(Buffer.alloc(200)).buffer)));
