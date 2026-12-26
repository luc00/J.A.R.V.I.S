/**
 * Pure onboarding state, validation, and release-readiness helpers for the
 * Starter / Commercial Clean Package (BYO Workspace & Protected Account).
 *
 * Security invariant: API keys and raw passcodes are NEVER stored in browser
 * storage or inside OnboardingConfig. Secrets live strictly in server-side
 * environment variables (.env / host Secrets).
 */

export interface OnboardingConfig {
  completed: boolean;
  workspaceName: string;
  ownerName: string;
  preferredAddress: string;
  cityTimezone: string;
  email: string;
  phoneNumber: string;
  protectedAccountEnabled: boolean;
  accountUsername: string;
  completedAt?: string;
}

export interface OnboardingValidationResult {
  valid: boolean;
  errors: Partial<Record<'workspaceName' | 'ownerName' | 'email' | 'phoneNumber' | 'accountUsername', string>>;
}

export interface ServerSetupStatus {
  geminiConfigured: boolean;
  twilioConfigured: boolean;
  appUrlConfigured: boolean;
  missingRequiredEnv: string[];
  optionalEnv: Array<{ name: string; configured: boolean }>;
  protectedAccountConfigured: boolean;
  protectedAccountSource: 'env' | 'claimed' | 'none';
}

export const DEFAULT_EMPTY_ONBOARDING: OnboardingConfig = {
  completed: false,
  workspaceName: '',
  ownerName: '',
  preferredAddress: 'signore',
  cityTimezone: 'Europe/Rome',
  email: '',
  phoneNumber: '',
  protectedAccountEnabled: false,
  accountUsername: '',
};

const EMAIL_SIMPLE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export function normalizeOnboardingConfig(input: unknown): OnboardingConfig {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_EMPTY_ONBOARDING };
  }
  const src = input as Record<string, unknown>;
  const str = (key: keyof OnboardingConfig, fallback = ''): string =>
    typeof src[key] === 'string' ? (src[key] as string).trim() : fallback;

  return {
    completed: src.completed === true,
    workspaceName: str('workspaceName'),
    ownerName: str('ownerName'),
    preferredAddress: str('preferredAddress', 'signore') || 'signore',
    cityTimezone: str('cityTimezone', 'Europe/Rome') || 'Europe/Rome',
    email: str('email'),
    phoneNumber: str('phoneNumber'),
    protectedAccountEnabled: src.protectedAccountEnabled === true,
    accountUsername: str('accountUsername'),
    completedAt: typeof src.completedAt === 'string' ? src.completedAt : undefined,
  };
}

export function validateOnboardingInput(input: {
  workspaceName: string;
  ownerName: string;
  email?: string;
  phoneNumber?: string;
  protectedAccountEnabled?: boolean;
  accountUsername?: string;
}): OnboardingValidationResult {
  const errors: OnboardingValidationResult['errors'] = {};

  const workspaceName = input.workspaceName.trim();
  const ownerName = input.ownerName.trim();
  const email = (input.email || '').trim();
  const phoneNumber = (input.phoneNumber || '').replace(/[\s().-]+/g, '').replace(/^00/, '+');
  const accountUsername = (input.accountUsername || '').trim();

  if (workspaceName.length < 2) {
    errors.workspaceName = 'Inserisci un nome per il tuo workspace (almeno 2 caratteri).';
  }
  if (ownerName.length < 2) {
    errors.ownerName = 'Inserisci il nome del titolare o del team.';
  }
  if (email && !EMAIL_SIMPLE_REGEX.test(email)) {
    errors.email = 'Inserisci un indirizzo email valido oppure lascia vuoto.';
  }
  if (phoneNumber && !E164_REGEX.test(phoneNumber)) {
    errors.phoneNumber = 'Usa il formato internazionale E.164 (es. +390000000000) oppure lascia vuoto.';
  }
  if (input.protectedAccountEnabled && accountUsername.length < 2) {
    errors.accountUsername = 'Inserisci un nome utente locale (almeno 2 caratteri).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function isOnboardingComplete(config: OnboardingConfig | null | undefined): boolean {
  if (!config || !config.completed) return false;
  return config.workspaceName.trim().length >= 2 && config.ownerName.trim().length >= 2;
}

/**
 * Generates a safe, placeholder-only .env template string for customer copy-paste.
 * Contains zero real keys or credentials.
 */
export function buildCleanEnvTemplate(): string {
  return [
    '# Obbligatoria per AI, chat, voce live, CAD e Web Agent',
    'GEMINI_API_KEY=',
    '',
    '# Consigliata in produzione / deploy pubblico',
    'APP_URL=http://localhost:3000',
    '',
    '# Opzionale: passcode amministratore per bloccare il workspace lato server',
    'WORKSPACE_ADMIN_PASSCODE=',
    '',
    '# Opzionale: bridge telefonico reale Twilio (senza queste usa alert in-app)',
    'TWILIO_ACCOUNT_SID=',
    'TWILIO_AUTH_TOKEN=',
    'TWILIO_FROM_NUMBER=',
    '',
    'PORT=3000',
  ].join('\n');
}

/**
 * Known sensitive patterns scanned by release checks before packaging.
 */
export const SECRET_SCAN_PATTERNS: Array<{ id: string; label: string; regex: RegExp }> = [
  { id: 'google-api-key', label: 'Google/Gemini API Key', regex: /AIza[0-9A-Za-z_-]{30,}/g },
  { id: 'openai-key', label: 'OpenAI API Key', regex: /\bsk-[A-Za-z0-9_-]{24,}\b/g },
  { id: 'github-token', label: 'GitHub Token', regex: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g },
  { id: 'twilio-sid', label: 'Twilio Account SID', regex: /\bAC[a-fA-F0-9]{32}\b/g },
  { id: 'private-key', label: 'Private Key Block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
];

export function scanTextForSecrets(text: string): Array<{ id: string; label: string }> {
  const hits: Array<{ id: string; label: string }> = [];
  for (const rule of SECRET_SCAN_PATTERNS) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(text)) {
      hits.push({ id: rule.id, label: rule.label });
    }
  }
  return hits;
}
