/**
 * Isolated loop guard ported from EricTechPro/jarvis (`loopguard.mjs`).
 * Prevents runaway repeated identical tool invocations within a rolling time window.
 * Zero external dependencies and browser-safe (no Node-only imports).
 */

export interface LoopGuardOptions {
  maxRepeats?: number;
  windowMs?: number;
}

export interface LoopGuardDecision {
  allowed: boolean;
  count: number;
  reason?: string;
}

interface GuardEntry {
  key: string;
  timestamp: number;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export class LoopGuard {
  private readonly maxRepeats: number;
  private readonly windowMs: number;
  private history: GuardEntry[] = [];

  constructor(options: LoopGuardOptions = {}) {
    this.maxRepeats = Math.max(2, options.maxRepeats ?? 3);
    this.windowMs = Math.max(1000, options.windowMs ?? 20_000);
  }

  check(toolName: string, args: Record<string, unknown> = {}, now: number = Date.now()): LoopGuardDecision {
    const cutoff = now - this.windowMs;
    this.history = this.history.filter((entry) => entry.timestamp >= cutoff);

    const key = `${toolName}::${stableStringify(args)}`;
    const priorMatches = this.history.filter((entry) => entry.key === key).length;
    const count = priorMatches + 1;

    if (count > this.maxRepeats) {
      return {
        allowed: false,
        count,
        reason: `LoopGuard: "${toolName}" bloccato temporaneamente dopo ${priorMatches} esecuzioni identiche consecutive.`,
      };
    }

    this.history.push({ key, timestamp: now });
    return { allowed: true, count };
  }

  reset(): void {
    this.history = [];
  }
}
