import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTranscriptChunk,
  computeLevelBars,
  downsampleTo16k,
  float32ToInt16Base64,
} from './audioResample';

test('downsampleTo16k preserves 16kHz input and accurately downsamples 48kHz to 16kHz', () => {
  const same = new Float32Array([0.1, -0.2, 0.3, -0.4]);
  assert.equal(downsampleTo16k(same, 16000), same);

  const src48k = new Float32Array(4800).fill(0.5);
  const out16k = downsampleTo16k(src48k, 48000);
  assert.equal(out16k.length, 1600);
  assert.ok(Math.abs(out16k[0] - 0.5) < 0.001);
  assert.ok(Math.abs(out16k[1599] - 0.5) < 0.001);
});

test('float32ToInt16Base64 clamps out-of-range samples safely and encodes valid PCM16 bytes', () => {
  const samples = new Float32Array([-2, -0.5, 0, 0.5, 2]);
  const b64 = float32ToInt16Base64(samples);
  const bytes = Buffer.from(b64, 'base64');
  assert.equal(bytes.byteLength, 10);
  assert.equal(bytes.readInt16LE(0), -32768);
  assert.equal(bytes.readInt16LE(4), 0);
  assert.equal(bytes.readInt16LE(8), 32767);
});

test('computeLevelBars gates near-silence and responds strongly to speech energy', () => {
  const quiet = new Float32Array(256).fill(0.002);
  const quietRes = computeLevelBars(quiet, 16);
  assert.equal(quietRes.bars.length, 16);
  assert.ok(quietRes.bars.every((v) => v === 0));

  const loud = new Float32Array(256).fill(0.25);
  const loudRes = computeLevelBars(loud, 16);
  assert.ok(loudRes.rms > 0.2);
  assert.ok(loudRes.bars.every((v) => v > 100));
});

test('appendTranscriptChunk merges streamed fragments cleanly', () => {
  assert.equal(appendTranscriptChunk('', ' Buon'), 'Buon');
  assert.equal(appendTranscriptChunk('Buon', 'giorno'), 'Buongiorno');
  assert.equal(appendTranscriptChunk('Buongiorno ', ', signore.'), 'Buongiorno, signore.');
  assert.equal(appendTranscriptChunk('Ciao', ' come stai?'), 'Ciao come stai?');
});
