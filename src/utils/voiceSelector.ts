export interface LiveVoiceOption {
  id: 'Charon' | 'Enceladus' | 'Orus' | 'Iapetus';
  label: string;
  description: string;
}

export const DEFAULT_LIVE_VOICE: LiveVoiceOption['id'] = 'Charon';

export const LIVE_MALE_VOICES: readonly LiveVoiceOption[] = [
  {
    id: 'Charon',
    label: 'Charon (Consigliata)',
    description: 'Voce maschile calma, profonda e naturale',
  },
  {
    id: 'Enceladus',
    label: 'Enceladus',
    description: 'Voce maschile morbida, pacata e intima',
  },
  {
    id: 'Orus',
    label: 'Orus',
    description: 'Voce maschile ferma, lucida ed equilibrata',
  },
  {
    id: 'Iapetus',
    label: 'Iapetus',
    description: 'Voce maschile chiara e rilassata',
  },
];

export const CALM_MALE_TTS_CONFIG = {
  lang: 'it-IT',
  rate: 0.93,
  pitch: 0.91,
};

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

const MALE_NAME_RE =
  /\b(luca|giorgio|diego|cosimo|giovanni|matteo|marco|paolo|giuseppe|filippo|emanuele|alessandro|leonardo|riccardo|lorenzo|davide|stefano|roberto|antonio|francesco|nicola|gabriele|enrico|thomas|daniel|oliver|george|brian|andrew|christopher|ryan|male|uomo)\b/i;

const FEMALE_NAME_RE =
  /\b(alice|elsa|federica|isabella|giulia|sofia|chiara|paola|silvia|elena|martina|beatrice|francesca|laura|anna|marta|sara|serena|valentina|camilla|samantha|victoria|karen|moira|tessa|fiona|zira|susan|hazel|female|donna|bianca|carla|lucia)\b/i;

const NATURAL_QUALITY_RE = /(natural|neural|online|wavenet|studio|premium|enhanced|hd)/i;

export function isAllowedLiveVoice(value: unknown): value is LiveVoiceOption['id'] {
  return (
    value === 'Charon' ||
    value === 'Enceladus' ||
    value === 'Orus' ||
    value === 'Iapetus'
  );
}

export function pickBestItalianMaleVoice<T extends VoiceLike>(voices: T[]): T | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  let best: T | null = null;
  let bestScore = -Infinity;

  for (const voice of voices) {
    const lang = (voice.lang || '').toLowerCase();
    const name = voice.name || '';
    let score = 0;

    if (lang === 'it-it') score += 50;
    else if (lang.startsWith('it')) score += 40;
    else if (lang.startsWith('en-gb')) score += 10;
    else if (lang.startsWith('en')) score += 4;
    else score -= 30;

    if (NATURAL_QUALITY_RE.test(name)) score += 32;
    if (MALE_NAME_RE.test(name)) score += 45;
    if (FEMALE_NAME_RE.test(name)) score -= 55;
    if (/google\s+italiano/i.test(name)) score += 8; // Fallback Italian voice if no dedicated male exists
    if (/microsoft/i.test(name) && /online|natural/i.test(name)) score += 12;
    if (voice.localService === false) score += 6;

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}
