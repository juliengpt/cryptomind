import test from 'node:test';
import assert from 'node:assert/strict';
import { floatVersPcm16, pcm16VersBase64, base64VersFloat, frequence, reechantillonner } from '../lib/audio.js';

test('conversion bornee', () => {
  const r = floatVersPcm16(new Float32Array([0, 1, -1, 2, -2]));
  assert.deepEqual([...r], [0, 32767, -32768, 32767, -32768]);
});
test('aller-retour base64', () => {
  const f = base64VersFloat(pcm16VersBase64(floatVersPcm16(new Float32Array([0, 0.5, -0.5]))));
  assert.equal(f.length, 3);
  [0, 0.5, -0.5].forEach((v, i) => assert.ok(Math.abs(f[i] - v) < 0.001));
});
test('frequence lue dans le format', () => {
  assert.equal(frequence('pcm_16000'), 16000);
});
test('format non pris en charge', () => {
  assert.throws(() => frequence('ulaw_8000'), /ulaw_8000/);
});
test('reechantillonnage 48 k vers 16 k', () => {
  assert.equal(reechantillonner(new Float32Array(480), 48000, 16000).length, 160);
});
test('meme frequence : inchange', () => {
  const e = new Float32Array([0.1, 0.2]);
  assert.equal(reechantillonner(e, 16000, 16000), e);
});
