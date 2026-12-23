import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractAllModelOutputText,
  formatToolResultsFallback,
} from './toolReplyFallback.ts';

test('extractAllModelOutputText combines multiple model_output steps and falls back to output_text', () => {
  const combined = extractAllModelOutputText({
    output_text: 'solo fine',
    steps: [
      { type: 'model_output', content: [{ type: 'text', text: 'Prima parte.' }] },
      { type: 'thought', summary: [{ type: 'text', text: 'pensiero interno' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'Seconda parte.' }] },
    ],
  });
  assert.equal(combined, 'Prima parte.\nSeconda parte.');

  assert.equal(extractAllModelOutputText({ output_text: '  Ciao signore!  ', steps: [] }), 'Ciao signore!');
});

test('formatToolResultsFallback produces truthful Italian replies addressing signore for executed tools', () => {
  const aptReply = formatToolResultsFallback([
    {
      id: '1',
      name: 'list_appointments',
      args: {},
      result: { appointments: [{ title: 'Call fornitore', date: '2026-12-23', time: '15:00' }] },
    },
  ]);
  assert.ok(aptReply.includes('signore'));
  assert.ok(aptReply.includes('Call fornitore'));

  const webReply = formatToolResultsFallback([
    {
      id: '2',
      name: 'run_web_agent',
      args: { prompt: 'meteo Milano' },
      result: { summary: 'A Milano oggi cielo sereno, 12°C.' },
    },
  ]);
  assert.ok(webReply.includes('12°C'));

  const blockedReply = formatToolResultsFallback([
    {
      id: '3',
      name: 'write_file',
      args: { path: '_raw/test.txt' },
      result: { status: 'blocked_by_guardrail', reason: 'Cartella protetta in sola lettura.' },
    },
  ]);
  assert.ok(blockedReply.includes('sola lettura'));
});
