import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanEnvTemplate,
  DEFAULT_EMPTY_ONBOARDING,
  isOnboardingComplete,
  normalizeOnboardingConfig,
  scanTextForSecrets,
  validateOnboardingInput,
} from './onboardingState';

test('DEFAULT_EMPTY_ONBOARDING starts clean and incomplete', () => {
  assert.equal(DEFAULT_EMPTY_ONBOARDING.completed, false);
  assert.equal(DEFAULT_EMPTY_ONBOARDING.workspaceName, '');
  assert.equal(DEFAULT_EMPTY_ONBOARDING.ownerName, '');
  assert.equal(DEFAULT_EMPTY_ONBOARDING.phoneNumber, '');
  assert.equal(isOnboardingComplete(DEFAULT_EMPTY_ONBOARDING), false);
});

test('validateOnboardingInput enforces workspace and owner fields and optional formats', () => {
  const emptyRes = validateOnboardingInput({ workspaceName: '', ownerName: 'A' });
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.workspaceName);
  assert.ok(emptyRes.errors.ownerName);

  const badContact = validateOnboardingInput({
    workspaceName: 'Studio Alpha',
    ownerName: 'Mario Rossi',
    email: 'not-an-email',
    phoneNumber: '12345',
    protectedAccountEnabled: true,
    accountUsername: '',
  });
  assert.equal(badContact.valid, false);
  assert.ok(badContact.errors.email);
  assert.ok(badContact.errors.phoneNumber);
  assert.ok(badContact.errors.accountUsername);

  const okRes = validateOnboardingInput({
    workspaceName: 'Studio Alpha',
    ownerName: 'Mario Rossi',
    email: 'owner@example.com',
    phoneNumber: '+39 000 111 2222',
    protectedAccountEnabled: true,
    accountUsername: 'admin',
  });
  assert.equal(okRes.valid, true);
  assert.deepEqual(okRes.errors, {});
});

test('normalizeOnboardingConfig and isOnboardingComplete validate persisted state', () => {
  const normalized = normalizeOnboardingConfig({
    completed: true,
    workspaceName: '  Studio Demo  ',
    ownerName: '  Cliente  ',
    email: '  cliente@example.com ',
  });
  assert.equal(normalized.workspaceName, 'Studio Demo');
  assert.equal(normalized.ownerName, 'Cliente');
  assert.equal(normalized.email, 'cliente@example.com');
  assert.equal(isOnboardingComplete(normalized), true);
  assert.equal(isOnboardingComplete({ ...normalized, completed: false }), false);
});

test('buildCleanEnvTemplate contains only empty/local placeholders and passes secret scan', () => {
  const tpl = buildCleanEnvTemplate();
  assert.ok(tpl.includes('GEMINI_API_KEY='));
  assert.ok(tpl.includes('WORKSPACE_ADMIN_PASSCODE='));
  assert.ok(tpl.includes('TWILIO_ACCOUNT_SID='));
  assert.deepEqual(scanTextForSecrets(tpl), []);
});

test('scanTextForSecrets flags leaked key patterns', () => {
  const fakeGoogleKey = `AIza${'0'.repeat(35)}`;
  const fakeTwilioSid = `AC${'a'.repeat(32)}`;
  const hits = scanTextForSecrets(`k=${fakeGoogleKey} sid=${fakeTwilioSid}`);
  assert.equal(hits.some((h) => h.id === 'google-api-key'), true);
  assert.equal(hits.some((h) => h.id === 'twilio-sid'), true);
});
