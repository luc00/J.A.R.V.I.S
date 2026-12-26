import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldBypassLanding } from './entryMode.ts';

test('shouldBypassLanding stays on Landing Page for fresh web visit', () => {
  assert.equal(
    shouldBypassLanding({ onboardingComplete: false, search: '', isStandalone: false }),
    false
  );
});

test('shouldBypassLanding skips Landing Page when launched from installed desktop icon (standalone)', () => {
  assert.equal(
    shouldBypassLanding({ onboardingComplete: false, search: '', isStandalone: true }),
    true
  );
});

test('shouldBypassLanding skips Landing Page when launched with ?entry=app', () => {
  assert.equal(
    shouldBypassLanding({ onboardingComplete: false, search: '?entry=app', isStandalone: false }),
    true
  );
});

test('shouldBypassLanding skips Landing Page when onboarding is already complete', () => {
  assert.equal(
    shouldBypassLanding({ onboardingComplete: true, search: '', isStandalone: false }),
    true
  );
});
