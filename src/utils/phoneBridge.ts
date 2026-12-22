/**
 * Pure phone bridge helpers for J.A.R.V.I.S outbound escalation calls.
 * Shared by the Express server (Twilio REST bridge) and frontend validation.
 */

const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const MAX_REASON_LENGTH = 500;

export function normalizePhoneNumber(raw: string): string {
  const compact = String(raw || '').replace(/[\s\-().]/g, '');
  if (compact.startsWith('00')) {
    return `+${compact.slice(2)}`;
  }
  return compact;
}

export function isValidE164(phone: string): boolean {
  return E164_REGEX.test(phone);
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const normalized = normalizePhoneNumber(phone);
  if (!normalized || normalized.length < 6) return null;
  const prefix = normalized.slice(0, Math.min(3, normalized.length - 4));
  const suffix = normalized.slice(-4);
  return `${prefix} ••• •• ${suffix}`;
}

export function escapeXmlForTwiml(text: string): string {
  const cleaned = String(text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_REASON_LENGTH);

  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTwimlSay(reason: string, urgency: 'normal' | 'urgent' = 'urgent'): string {
  const safeReason =
    escapeXmlForTwiml(reason) || 'J.A.R.V.I.S richiede la tua attenzione nella dashboard.';
  const intro =
    urgency === 'urgent'
      ? 'Attenzione. Chiamata urgente da Jarvis.'
      : 'Buongiorno. Aggiornamento da Jarvis.';
  const outro = 'Puoi aprire la dashboard di Jarvis per verificare i dettagli e rispondere.';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Say language="it-IT" voice="Polly.Giorgio">${intro}</Say>`,
    '  <Pause length="1"/>',
    `  <Say language="it-IT" voice="Polly.Giorgio">${safeReason}</Say>`,
    '  <Pause length="1"/>',
    `  <Say language="it-IT" voice="Polly.Giorgio">${outro}</Say>`,
    '</Response>',
  ].join('');
}

export interface RateLimitOptions {
  cooldownMs?: number;
  maxPerWindow?: number;
  windowMs?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSec?: number;
  reason?: string;
}

export function createCallRateLimiter(options: RateLimitOptions = {}) {
  const cooldownMs = options.cooldownMs ?? 15_000;
  const maxPerWindow = options.maxPerWindow ?? 5;
  const windowMs = options.windowMs ?? 10 * 60_000;
  const timestamps: number[] = [];

  return {
    check(now: number = Date.now()): RateLimitDecision {
      // Prune timestamps outside the rolling window
      while (timestamps.length > 0 && now - timestamps[0] >= windowMs) {
        timestamps.shift();
      }

      const last = timestamps[timestamps.length - 1];
      if (last !== undefined && now - last < cooldownMs) {
        const retryAfterSec = Math.max(1, Math.ceil((cooldownMs - (now - last)) / 1000));
        return {
          allowed: false,
          retryAfterSec,
          reason: `Attendi ${retryAfterSec} secondi prima di avviare un'altra chiamata.`,
        };
      }

      if (timestamps.length >= maxPerWindow) {
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000));
        return {
          allowed: false,
          retryAfterSec,
          reason: `Limite di sicurezza raggiunto (${maxPerWindow} chiamate in ${Math.round(
            windowMs / 60_000
          )} minuti). Riprova tra ${retryAfterSec} secondi.`,
        };
      }

      timestamps.push(now);
      return { allowed: true };
    },
    reset() {
      timestamps.length = 0;
    },
  };
}
