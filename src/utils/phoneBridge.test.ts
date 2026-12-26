import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTwimlSay,
  createCallRateLimiter,
  escapeXmlForTwiml,
  isValidE164,
  maskPhoneNumber,
  normalizePhoneNumber,
} from './phoneBridge.ts';

test('normalizePhoneNumber strips formatting and converts 00 prefix', () => {
  assert.equal(normalizePhoneNumber('+39 000 111 2222'), '+390001112222');
  assert.equal(normalizePhoneNumber('0039-000-111-2222'), '+390001112222');
  assert.equal(normalizePhoneNumber('(+39) 000.111.2222'), '+390001112222');
});

test('isValidE164 accepts valid international numbers and rejects invalid input', () => {
  assert.equal(isValidE164('+390001112222'), true);
  assert.equal(isValidE164('+14155552671'), true);
  assert.equal(isValidE164('0001112222'), false);
  assert.equal(isValidE164('+039123456'), false);
  assert.equal(isValidE164('+39<script>'), false);
  assert.equal(isValidE164('+123'), false);
});

test('maskPhoneNumber hides middle digits safely', () => {
  assert.equal(maskPhoneNumber('+390001112222'), '+39 ••• •• 2222');
  assert.equal(maskPhoneNumber(''), null);
  assert.equal(maskPhoneNumber(null), null);
});

test('escapeXmlForTwiml escapes XML entities, strips control chars, and caps length', () => {
  const escaped = escapeXmlForTwiml('Test <Dial>+1</Dial> & "alert" \'now\'\u0000!');
  assert.equal(escaped, 'Test &lt;Dial&gt;+1&lt;/Dial&gt; &amp; &quot;alert&quot; &apos;now&apos; !');
  const longText = 'a'.repeat(700);
  assert.equal(escapeXmlForTwiml(longText).length, 500);
});

test('buildTwimlSay builds valid escaped Italian TwiML', () => {
  const twiml = buildTwimlSay('Verifica <Pause/> urgente & briefing', 'urgent');
  assert.ok(twiml.includes('voice="Polly.Giorgio"'));
  assert.ok(twiml.includes('language="it-IT"'));
  assert.ok(twiml.includes('Chiamata urgente da Jarvis.'));
  assert.ok(twiml.includes('Verifica &lt;Pause/&gt; urgente &amp; briefing'));
  assert.ok(!twiml.includes('<Pause/>'));

  const normalTwiml = buildTwimlSay('Promemoria riunione', 'normal');
  assert.ok(normalTwiml.includes('Aggiornamento da Jarvis.'));
});

test('createCallRateLimiter enforces cooldown and rolling window cap', () => {
  const limiter = createCallRateLimiter({
    cooldownMs: 10_000,
    maxPerWindow: 3,
    windowMs: 60_000,
  });

  assert.equal(limiter.check(1_000).allowed, true);
  const tooSoon = limiter.check(5_000);
  assert.equal(tooSoon.allowed, false);
  assert.equal(tooSoon.retryAfterSec, 6);

  assert.equal(limiter.check(12_000).allowed, true);
  assert.equal(limiter.check(25_000).allowed, true);

  const capped = limiter.check(40_000);
  assert.equal(capped.allowed, false);
  assert.ok((capped.reason || '').includes('Limite di sicurezza'));

  assert.equal(limiter.check(62_000).allowed, true);
});
