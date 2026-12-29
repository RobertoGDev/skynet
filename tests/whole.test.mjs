import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } from 'mediabunny';
import { wholeVideo } from '../src/lib/vision/whole.js';

// Un MP4 a trozos de un segundo, como los que graba el navegador
async function pieces(seconds) {
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 1 }), target: new BufferTarget() });
    const source = new EncodedVideoPacketSource('avc');
    output.addVideoTrack(source);
    await output.start();
    const description = Uint8Array.from([1, 66, 0, 30, 255, 225, 0, 9, 103, 66, 0, 30, 171, 64, 80, 30, 200, 1, 0, 4, 104, 206, 60, 128]);
    const meta = { decoderConfig: { codec: 'avc1.42001e', codedWidth: 640, codedHeight: 480, description } };
    for (let i = 0; i < seconds * 10; i++) await source.add(new EncodedPacket(Uint8Array.from([0, 0, 0, 2, i % 10 ? 65 : 101, i]), i % 10 ? 'delta' : 'key', i / 10, 0.1), meta);
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
}
async function read(blob) {
    const bytes = Buffer.from(await blob.arrayBuffer()), boxes = [];
    for (let at = 0; at < bytes.length; at += bytes.readUInt32BE(at)) boxes.push(bytes.toString('latin1', at + 4, at + 8));
    const count = bytes.indexOf('stsz'); // muestras que ve quien solo lee el índice
    return { boxes, samples: bytes.readUInt32BE(count + 12) };
}

test('el vídeo para compartir va entero, no a trozos', async () => {
    const raw = await pieces(30), before = await read(raw);
    assert.ok(before.boxes.filter((name) => name === 'moof').length > 20);
    assert.equal(before.samples, 0);
    const made = await wholeVideo(raw, 'video/mp4'), after = await read(made);
    assert.equal(made.type, 'video/mp4');
    assert.ok(!after.boxes.includes('moof'));
    assert.ok(after.boxes.indexOf('moov') < after.boxes.indexOf('mdat'));
    assert.equal(after.samples, 300);
});
test('un archivo que no se entiende da error, para poder usar el original', async () => {
    await assert.rejects(wholeVideo(new Blob(['nada']), 'video/mp4'));
});
