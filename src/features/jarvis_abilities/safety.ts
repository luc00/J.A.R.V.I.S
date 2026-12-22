/**
 * Isolated safety guardrails ported from EricTechPro/jarvis (`safety.mjs`, `hands/main.swift`, `hands-win/src/logic.rs`).
 * Zero external dependencies. Enforces conservative defaults:
 * - HANDS_OFF blocks terminals, password managers, registry, and OS security settings
 * - _raw / read-only roots deny writes
 * - risky actions (English + Italian) require explicit user confirmation
 * - telemetry is always disabled
 */

export const JARVIS_TELEMETRY_ENABLED = false;

export const READ_ONLY_REASON =
  'Cartella _raw / origine in sola lettura: J.A.R.V.I.S può leggere questi contenuti ma non modificarli.';

export type SafetyVerdict = 'SAFE' | 'ASK' | 'BLOCK';

export const HANDS_OFF_APPS: readonly string[] = [
  // macOS terminals & scripting
  'terminal',
  'iterm',
  'iterm2',
  'warp',
  'ghostty',
  'kitty',
  'alacritty',
  'wezterm',
  'wezterm-gui',
  'hyper',
  'tabby',
  'rio',
  'script editor',
  'automator',
  // macOS security & system
  'keychain access',
  'passwords',
  'system settings',
  'system preferences',
  'xcode',
  'console',
  'activity monitor',
  'disk utility',
  'migration assistant',
  'installer',
  // Windows shells & admin
  'cmd',
  'cmd.exe',
  'powershell',
  'powershell.exe',
  'powershell_ise',
  'pwsh',
  'windowsterminal',
  'windows terminal',
  'openconsole',
  'conhost',
  'mintty',
  'wsl',
  'wslhost',
  'wslg',
  'putty',
  'regedit',
  'regedit.exe',
  'mmc',
  'taskmgr',
  'task manager',
  'systemsettings',
  'consent',
  'impostazioni di sistema',
  'pannello di controllo',
  'control panel',
  'prompt dei comandi',
  // Password managers
  '1password',
  'bitwarden',
  'keepass',
  'keepassxc',
  'lastpass',
  'dashlane',
  'proton pass',
  'nordpass',
];

const RISKY_KEYWORDS_RE =
  /\b(delete|remove|erase|wipe|format|uninstall|pay|purchase|buy|checkout|transfer|wire|send|submit|post|publish|shutdown|restart|reboot|logout|sign out|elimina|cancella|rimuovi|formatta|disinstalla|paga|acquista|compra|bonifico|invia|spedisci|pubblica|spegni|riavvia|esci|disconnetti|chiama)\b/i;

const SECRET_KEY_RE = /(api[_-]?key|token|secret|password|passwd|auth|cookie|credential|private[_-]?key)/i;

export function normalizeAppToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.app$/i, '')
    .replace(/\.exe$/i, '')
    .replace(/^.*[/\\]/, '');
}

export function isHandsOffApp(nameOrPath: string): boolean {
  const token = normalizeAppToken(nameOrPath);
  if (!token) return false;
  return HANDS_OFF_APPS.some((blocked) => {
    const b = blocked.toLowerCase();
    return token === b || token.includes(b);
  });
}

export function isRawReadOnlyPath(pathOrRef: string, extraReadOnlyRoots: string[] = []): boolean {
  const normalized = pathOrRef.replace(/\\/g, '/').toLowerCase();
  const segments = normalized.split('/').filter(Boolean);
  if (segments.includes('_raw') || normalized.startsWith('_raw') || normalized.includes('/_raw/')) {
    return true;
  }
  return extraReadOnlyRoots.some((root) => {
    const r = root.replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '');
    return r.length > 0 && (normalized === r || normalized.startsWith(`${r}/`));
  });
}

export function isRiskyAction(label: string): boolean {
  if (!label) return false;
  return RISKY_KEYWORDS_RE.test(label);
}

export function redactArgs(_toolName: string, args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(args || {})) {
    if (SECRET_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
      continue;
    }
    if (/phone|tel|cell/i.test(key) && typeof val === 'string') {
      const digits = val.replace(/\s+/g, '');
      out[key] = digits.length > 4 ? `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}` : '****';
      continue;
    }
    if (typeof val === 'string' && val.length > 240) {
      out[key] = `${val.slice(0, 240)}… [truncated ${val.length - 240} chars]`;
      continue;
    }
    out[key] = val;
  }
  return out;
}

export interface ActionCheckInput {
  name: string;
  target?: string;
  isRaw?: boolean;
  isWrite?: boolean;
  category?: 'project' | 'folder' | 'app' | 'file';
  label?: string;
  readOnlyRoots?: string[];
}

export interface ActionCheckResult {
  verdict: SafetyVerdict;
  reason: string;
}

export function classifyAction(input: ActionCheckInput): ActionCheckResult {
  const target = input.target || '';

  if (input.name === 'trigger_phone_call') {
    return {
      verdict: 'ASK',
      reason: 'Le chiamate telefoniche richiedono conferma esplicita prima dell’invio.',
    };
  }

  if (target && (input.category === 'app' || /open_app|focus_app|launch_app/i.test(input.name))) {
    if (isHandsOffApp(target)) {
      return {
        verdict: 'BLOCK',
        reason: `App protetta da HANDS_OFF: "${target}" non può essere controllata da J.A.R.V.I.S.`,
      };
    }
  }

  if (target && isHandsOffApp(target) && input.isWrite) {
    return {
      verdict: 'BLOCK',
      reason: `Risorsa protetta da HANDS_OFF: "${target}".`,
    };
  }

  if (input.isWrite && (input.isRaw || (target && isRawReadOnlyPath(target, input.readOnlyRoots)))) {
    return {
      verdict: 'BLOCK',
      reason: READ_ONLY_REASON,
    };
  }

  if (input.isWrite || isRiskyAction(input.name) || isRiskyAction(input.label || '') || isRiskyAction(target)) {
    return {
      verdict: 'ASK',
      reason: 'Azione potenzialmente invasiva: richiesta conferma utente.',
    };
  }

  return {
    verdict: 'SAFE',
    reason: 'Operazione consentita dai guardrail predefiniti.',
  };
}
