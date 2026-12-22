import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALM_MALE_TTS_CONFIG,
  DEFAULT_LIVE_VOICE,
  isAllowedLiveVoice,
  pickBestItalianMaleVoice,
} from './voiceSelector.ts';

test('default live voice is calm male Charon and allowlist rejects unknown names', () => {
  assert.equal(DEFAULT_LIVE_VOICE, 'Charon');
  assert.equal(isAllowedLiveVoice('Charon'), true);
  assert.equal(isAllowedLiveVoice('Enceladus'), true);
  assert.equal(isAllowedLiveVoice('Orus'), true);
  assert.equal(isAllowedLiveVoice('Iapetus'), true);
  assert.equal(isAllowedLiveVoice('Kore'), false);
  assert.equal(CALM_MALE_TTS_CONFIG.lang, 'it-IT');
  assert.ok(CALM_MALE_TTS_CONFIG.rate < 1.0);
  assert.ok(CALM_MALE_TTS_CONFIG.pitch < 1.0);
});

test('pickBestItalianMaleVoice prefers natural Italian male voice over female or English voices', () => {
  const voices = [
    { name: 'Microsoft Elsa - Italian (Italy)', lang: 'it-IT', localService: true },
    { name: 'Google UK English Male', lang: 'en-GB', localService: false },
    { name: 'Microsoft Diego Online (Natural) - Italian (Italy)', lang: 'it-IT', localService: false },
    { name: 'Alice', lang: 'it-IT', localService: true },
  ];
  const chosen = pickBestItalianMaleVoice(voices);
  assert.equal(chosen?.name, 'Microsoft Diego Online (Natural) - Italian (Italy)');
});

test('pickBestItalianMaleVoice falls back gracefully to any Italian voice if no male label exists', () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Google italiano', lang: 'it-IT', localService: false },
  ];
  const chosen = pickBestItalianMaleVoice(voices);
  assert.equal(chosen?.name, 'Google italiano');
});
