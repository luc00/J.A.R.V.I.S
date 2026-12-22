import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bringsWindowToFront,
  clampBrightness,
  clampHue,
  colorNameToHsv,
  DEFAULT_TOOL_PERMISSIONS,
  formatMemoryTranscript,
  requiresConfirmation,
  sanitizeProjectName,
} from './adaState';

test('requiresConfirmation respects tool permission toggles', () => {
  assert.equal(requiresConfirmation('generate_cad', DEFAULT_TOOL_PERMISSIONS), true);
  assert.equal(requiresConfirmation('run_web_agent', DEFAULT_TOOL_PERMISSIONS), true);
  assert.equal(requiresConfirmation('control_light', DEFAULT_TOOL_PERMISSIONS), false);
  assert.equal(requiresConfirmation('unknown_tool', DEFAULT_TOOL_PERMISSIONS), false);
});

test('clampBrightness and clampHue keep values in valid ranges', () => {
  assert.equal(clampBrightness(-15), 0);
  assert.equal(clampBrightness(140), 100);
  assert.equal(clampBrightness(42.7), 43);
  assert.equal(clampHue(370), 10);
  assert.equal(clampHue(-30), 330);
});

test('colorNameToHsv maps common lighting names', () => {
  assert.deepEqual(colorNameToHsv('cyan'), { h: 185, s: 100, v: 100 });
  assert.deepEqual(colorNameToHsv('Warm White'), { h: 34, s: 45, v: 100 });
  assert.equal(colorNameToHsv('nonexistent_shade'), null);
});

test('sanitizeProjectName normalizes user input safely', () => {
  assert.equal(sanitizeProjectName('Iron Man Helmet!'), 'iron_man_helmet');
  assert.equal(sanitizeProjectName('   '), 'default');
});

test('formatMemoryTranscript emits structured text log', () => {
  const out = formatMemoryTranscript(
    [
      { id: '1', sender: 'USER', text: 'Hello Ada', time: '12:00:00' },
      { id: '2', sender: 'ADA', text: 'Online, Sir.', time: '12:00:01' },
    ],
    'alpha_build'
  );
  assert.ok(out.includes('Project: alpha_build'));
  assert.ok(out.includes('[12:00:00] USER: Hello Ada'));
  assert.ok(out.includes('[12:00:01] ADA: Online, Sir.'));
});

test('bringsWindowToFront moves active window to top of stack', () => {
  assert.deepEqual(bringsWindowToFront(['chat', 'cad', 'kasa'], 'cad'), ['chat', 'kasa', 'cad']);
});
