/**
 * Structured user & business knowledge base for J.A.R.V.I.S plus automatic
 * missing-information detection and natural Italian phrasing helpers.
 */

import type { BrainSourceNode } from './secondbrain';

export type CommunicationStyle = 'amichevole' | 'diretto' | 'professionale_caldo';
export type GapPriority = 'critical' | 'recommended' | 'helpful';
export type FactCategory = 'business' | 'personale' | 'clienti' | 'processi' | 'preferenze';

export interface UserKnowledgeProfile {
  // Identità e tono
  preferredName: string;
  role: string;
  communicationStyle: CommunicationStyle;
  cityTimezone: string;
  email: string;
  // Business e offerta
  companyName: string;
  sector: string;
  offerings: string;
  idealClients: string;
  goals: string;
  pricingOrBudget: string;
  kpis: string;
  // Team e partner
  keyPeople: string;
  suppliersOrPartners: string;
  approvalRules: string;
  // Orari e agenda
  workingHours: string;
  meetingDays: string;
  defaultMeetingMinutes: string;
  protectedTime: string;
  // Regole operative e contesto libero
  urgentCallCriteria: string;
  neverDo: string;
  autonomousDecisions: string;
  extraContext: string;
}

export interface KnowledgeFact {
  id: string;
  category: FactCategory;
  title: string;
  content: string;
  createdAt: string;
}

export type ProfileFieldKey = keyof UserKnowledgeProfile;

export interface MissingInfoItem {
  id: string;
  category: 'identita' | 'business' | 'agenda' | 'team' | 'regole' | 'fonti';
  label: string;
  priority: GapPriority;
  question: string;
  whyItMatters: string;
  placeholder: string;
  target: 'profile' | 'fact' | 'sources' | 'phone';
  fieldKey?: ProfileFieldKey;
  inputType?: 'text' | 'textarea' | 'select';
  options?: Array<{ value: string; label: string }>;
}

export interface KnowledgeGapReport {
  completenessPercent: number;
  filledCount: number;
  totalTrackedCount: number;
  criticalMissingCount: number;
  missingItems: MissingInfoItem[];
  nextQuestion: string | null;
}

export const FACT_CATEGORY_LABELS: Record<FactCategory, string> = {
  business: 'Business',
  personale: 'Personale',
  clienti: 'Clienti',
  processi: 'Processi',
  preferenze: 'Preferenze',
};

export const COMMUNICATION_STYLE_LABELS: Record<CommunicationStyle, string> = {
  amichevole: 'Naturale e alla mano',
  diretto: 'Diretto ed essenziale',
  professionale_caldo: 'Professionale ma umano',
};

export const DEFAULT_USER_PROFILE: UserKnowledgeProfile = {
  preferredName: 'signore',
  role: '',
  communicationStyle: 'amichevole',
  cityTimezone: 'Italia (Europe/Rome)',
  email: '',
  companyName: '',
  sector: '',
  offerings: '',
  idealClients: '',
  goals: '',
  pricingOrBudget: '',
  kpis: '',
  keyPeople: '',
  suppliersOrPartners: '',
  approvalRules: '',
  workingHours: '',
  meetingDays: '',
  defaultMeetingMinutes: '30',
  protectedTime: '',
  urgentCallCriteria: '',
  neverDo: '',
  autonomousDecisions: '',
  extraContext: '',
};

export function normalizeUserProfile(input: unknown): UserKnowledgeProfile {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const str = (k: ProfileFieldKey, fallback = ''): string => {
    const val = src[k];
    return typeof val === 'string' ? val.trim() : fallback;
  };
  const rawStyle = src.communicationStyle;
  const communicationStyle: CommunicationStyle =
    rawStyle === 'diretto' || rawStyle === 'professionale_caldo' || rawStyle === 'amichevole'
      ? rawStyle
      : DEFAULT_USER_PROFILE.communicationStyle;

  return {
    preferredName: str('preferredName', DEFAULT_USER_PROFILE.preferredName) || DEFAULT_USER_PROFILE.preferredName,
    role: str('role'),
    communicationStyle,
    cityTimezone: str('cityTimezone', DEFAULT_USER_PROFILE.cityTimezone),
    email: str('email'),
    companyName: str('companyName'),
    sector: str('sector'),
    offerings: str('offerings'),
    idealClients: str('idealClients'),
    goals: str('goals'),
    pricingOrBudget: str('pricingOrBudget'),
    kpis: str('kpis'),
    keyPeople: str('keyPeople'),
    suppliersOrPartners: str('suppliersOrPartners'),
    approvalRules: str('approvalRules'),
    workingHours: str('workingHours'),
    meetingDays: str('meetingDays'),
    defaultMeetingMinutes: str('defaultMeetingMinutes', DEFAULT_USER_PROFILE.defaultMeetingMinutes),
    protectedTime: str('protectedTime'),
    urgentCallCriteria: str('urgentCallCriteria'),
    neverDo: str('neverDo'),
    autonomousDecisions: str('autonomousDecisions'),
    extraContext: str('extraContext'),
  };
}

interface FieldCheckSpec {
  key: ProfileFieldKey;
  category: MissingInfoItem['category'];
  label: string;
  priority: GapPriority;
  question: string;
  whyItMatters: string;
  placeholder: string;
  inputType: 'text' | 'textarea';
}

const PROFILE_CHECKS: readonly FieldCheckSpec[] = [
  {
    key: 'preferredName',
    category: 'identita',
    label: 'Come rivolgermi a te',
    priority: 'critical',
    question: 'Come preferisci che ti chiami?',
    whyItMatters: 'Di base ti chiamo "signore", ma puoi indicare qui il tuo nome o un altro appellativo.',
    placeholder: 'es. signore, Luca, Marco...',
    inputType: 'text',
  },
  {
    key: 'companyName',
    category: 'business',
    label: 'Nome attività o azienda',
    priority: 'critical',
    question: 'Come si chiama la tua azienda o il tuo progetto principale?',
    whyItMatters: 'Mi serve per contestualizzare email, report e appuntamenti.',
    placeholder: 'es. Studio Nova, Officina Rossi...',
    inputType: 'text',
  },
  {
    key: 'offerings',
    category: 'business',
    label: 'Cosa vendi o offri',
    priority: 'critical',
    question: 'In breve, di cosa ti occupi e cosa offri ai tuoi clienti?',
    whyItMatters: 'Senza questo rischio di darti risposte troppo generiche.',
    placeholder: 'es. Prototipi 3D su misura e consulenza CAD per aziende...',
    inputType: 'textarea',
  },
  {
    key: 'goals',
    category: 'business',
    label: 'Obiettivi attuali',
    priority: 'critical',
    question: 'Quali sono i 2-3 obiettivi principali che vuoi raggiungere nei prossimi mesi?',
    whyItMatters: 'Mi aiuta a dare la giusta priorità alle attività e ai resoconti.',
    placeholder: 'es. Chiudere 5 nuovi clienti, ridurre tempi di consegna...',
    inputType: 'textarea',
  },
  {
    key: 'workingHours',
    category: 'agenda',
    label: 'Orari di lavoro',
    priority: 'recommended',
    question: 'In che fascia oraria lavori di solito?',
    whyItMatters: 'Così non ti propongo appuntamenti o call fuori orario.',
    placeholder: 'es. Lun-Ven 09:00-18:30',
    inputType: 'text',
  },
  {
    key: 'idealClients',
    category: 'business',
    label: 'Clienti ideali',
    priority: 'recommended',
    question: 'Che tipo di clienti segui o vorresti attirare?',
    whyItMatters: 'Rende preventivi, ricerche e analisi molto più mirati.',
    placeholder: 'es. PMI manifatturiere del Nord Italia, studi di design...',
    inputType: 'text',
  },
  {
    key: 'urgentCallCriteria',
    category: 'regole',
    label: 'Quando chiamarti davvero',
    priority: 'recommended',
    question: 'In quali casi vuoi che ti chiami davvero al telefono?',
    whyItMatters: 'Evito chiamate inutili e ti avviso subito solo quando conta.',
    placeholder: 'es. Scadenze saltate, problemi clienti VIP, errori critici stampa...',
    inputType: 'textarea',
  },
  {
    key: 'role',
    category: 'identita',
    label: 'Il tuo ruolo',
    priority: 'recommended',
    question: 'Che ruolo hai dentro l’attività?',
    whyItMatters: 'Mi fa capire quali decisioni prendi tu e quali deleghi.',
    placeholder: 'es. Fondatore, responsabile tecnico, freelance...',
    inputType: 'text',
  },
  {
    key: 'sector',
    category: 'business',
    label: 'Settore',
    priority: 'helpful',
    question: 'In che settore operi?',
    whyItMatters: 'Affina le ricerche web e il linguaggio tecnico che uso.',
    placeholder: 'es. Stampa 3D, architettura, consulenza IT...',
    inputType: 'text',
  },
  {
    key: 'keyPeople',
    category: 'team',
    label: 'Team e persone chiave',
    priority: 'helpful',
    question: 'Ci sono collaboratori, soci o contatti che nomini spesso?',
    whyItMatters: 'Quando ne parli capisco subito chi sono e cosa fanno.',
    placeholder: 'es. Giulia (amministrazione), Paolo (produzione)...',
    inputType: 'textarea',
  },
  {
    key: 'pricingOrBudget',
    category: 'business',
    label: 'Prezzi e budget',
    priority: 'helpful',
    question: 'Hai listini tipici, tariffe orarie o soglie di budget importanti?',
    whyItMatters: 'Mi aiuta quando preparo bozze di preventivi o valutazioni.',
    placeholder: 'es. Tariffa 80€/h, margine minimo 30%...',
    inputType: 'text',
  },
  {
    key: 'kpis',
    category: 'business',
    label: 'Numeri da tenere d’occhio',
    priority: 'helpful',
    question: 'Quali numeri o KPI guardi ogni settimana?',
    whyItMatters: 'Li metterò al centro dei miei resoconti.',
    placeholder: 'es. Preventivi inviati, fatturato mensile, consegne puntuali...',
    inputType: 'text',
  },
  {
    key: 'meetingDays',
    category: 'agenda',
    label: 'Giorni preferiti per call',
    priority: 'helpful',
    question: 'Ci sono giorni in cui preferisci concentrare le riunioni?',
    whyItMatters: 'Ti tengo liberi gli altri giorni per lavorare concentrato.',
    placeholder: 'es. Martedì e giovedì pomeriggio',
    inputType: 'text',
  },
  {
    key: 'protectedTime',
    category: 'agenda',
    label: 'Fasce da non toccare',
    priority: 'helpful',
    question: 'Hai momenti sacri in cui non vuoi mai appuntamenti?',
    whyItMatters: 'Li proteggerò sempre quando organizzo l’agenda.',
    placeholder: 'es. Mattine fino alle 10:30, pausa 13:00-14:00',
    inputType: 'text',
  },
  {
    key: 'email',
    category: 'identita',
    label: 'Email di riferimento',
    priority: 'helpful',
    question: 'Qual è la tua email principale di lavoro?',
    whyItMatters: 'Comoda per bozze, firme e riferimenti rapidi.',
    placeholder: 'es. nome@azienda.it',
    inputType: 'text',
  },
  {
    key: 'neverDo',
    category: 'regole',
    label: 'Cosa non fare mai',
    priority: 'helpful',
    question: 'C’è qualcosa che non dovrei mai fare o proporre?',
    whyItMatters: 'Imposto i tuoi paletti chiari fin da subito.',
    placeholder: 'es. Mai confermare sconti o spostare consegne senza chiedermelo...',
    inputType: 'textarea',
  },
  {
    key: 'autonomousDecisions',
    category: 'regole',
    label: 'Cosa posso gestire da solo',
    priority: 'helpful',
    question: 'Quali piccole azioni posso svolgere in autonomia senza aspettarti?',
    whyItMatters: 'Rende l’assistenza molto più fluida e veloce.',
    placeholder: 'es. Riassumere note, preparare bozze, segnare promemoria...',
    inputType: 'textarea',
  },
  {
    key: 'suppliersOrPartners',
    category: 'team',
    label: 'Fornitori o partner',
    priority: 'helpful',
    question: 'Lavori con fornitori o partner fissi che devo conoscere?',
    whyItMatters: 'Utile per ordini, call e tracciamento scadenze.',
    placeholder: 'es. Fornitore filamenti XYZ, commercialista Rossi...',
    inputType: 'text',
  },
  {
    key: 'approvalRules',
    category: 'team',
    label: 'Chi approva cosa',
    priority: 'helpful',
    question: 'Se lavori in team, chi approva preventivi o modifiche importanti?',
    whyItMatters: 'Evito passaggi mancati o ritardi.',
    placeholder: 'es. Tutto passa da me sopra i 1.000€',
    inputType: 'text',
  },
];

const PRIORITY_RANK: Record<GapPriority, number> = {
  critical: 0,
  recommended: 1,
  helpful: 2,
};

export function analyzeKnowledgeGaps(params: {
  profile: UserKnowledgeProfile;
  facts: KnowledgeFact[];
  sources: BrainSourceNode[];
  phoneNumber: string;
}): KnowledgeGapReport {
  const { profile, facts, sources, phoneNumber } = params;
  const missingItems: MissingInfoItem[] = [];
  let filledCount = 0;

  for (const spec of PROFILE_CHECKS) {
    const val = (profile[spec.key] || '').trim();
    if (val.length > 0) {
      filledCount += 1;
    } else {
      missingItems.push({
        id: `gap-${spec.key}`,
        category: spec.category,
        label: spec.label,
        priority: spec.priority,
        question: spec.question,
        whyItMatters: spec.whyItMatters,
        placeholder: spec.placeholder,
        target: 'profile',
        fieldKey: spec.key,
        inputType: spec.inputType,
      });
    }
  }

  let totalTrackedCount = PROFILE_CHECKS.length;

  // Phone number check
  totalTrackedCount += 1;
  if (phoneNumber.trim().length >= 8) {
    filledCount += 1;
  } else {
    missingItems.push({
      id: 'gap-phone',
      category: 'identita',
      label: 'Numero per chiamate urgenti',
      priority: 'critical',
      question: 'A che numero posso chiamarti se c’è qualcosa di davvero urgente?',
      whyItMatters: 'Senza un numero salvato non posso raggiungerti fuori dall’app.',
      placeholder: '+39...',
      target: 'phone',
    });
  }

  // Real user sources vs starter examples check
  totalTrackedCount += 1;
  const hasRealSource = sources.some(
    (s) => s.enabled && !`${s.summary || ''} ${s.content || ''}`.toLowerCase().includes('(esempio)')
  );
  if (hasRealSource) {
    filledCount += 1;
  } else {
    missingItems.push({
      id: 'gap-real-sources',
      category: 'fonti',
      label: 'Almeno una fonte o file reale',
      priority: 'recommended',
      question: 'Vuoi collegare almeno una cartella, nota o file reale del tuo lavoro?',
      whyItMatters: 'Al momento vedo solo esempi iniziali: con i tuoi documenti posso aiutarti davvero.',
      placeholder: '',
      target: 'sources',
    });
  }

  // Extra knowledge note check
  totalTrackedCount += 1;
  if (facts.length > 0 || profile.extraContext.trim().length > 0) {
    filledCount += 1;
  } else {
    missingItems.push({
      id: 'gap-extra-facts',
      category: 'business',
      label: 'Contesto extra o appunti liberi',
      priority: 'helpful',
      question: 'C’è qualche dettaglio extra su di te o sul tuo modo di lavorare che dovrei sapere?',
      whyItMatters: 'Più contesto mi dai, più le mie risposte diventano mirate e utili.',
      placeholder: 'es. Preferisco riepiloghi brevi il lunedì mattina...',
      target: 'fact',
      inputType: 'textarea',
    });
  }

  missingItems.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const completenessPercent =
    totalTrackedCount === 0 ? 100 : Math.round((filledCount / totalTrackedCount) * 100);
  const criticalMissingCount = missingItems.filter((m) => m.priority === 'critical').length;

  return {
    completenessPercent,
    filledCount,
    totalTrackedCount,
    criticalMissingCount,
    missingItems,
    nextQuestion: missingItems[0]?.question ?? null,
  };
}

export function buildProfilePromptContext(
  profile: UserKnowledgeProfile,
  facts: KnowledgeFact[],
  gapReport: KnowledgeGapReport
): string {
  const lines: string[] = [];

  const pushIf = (label: string, value: string) => {
    const clean = value.trim();
    if (clean) lines.push(`- ${label}: ${clean}`);
  };

  lines.push(`Stile comunicazione preferito: ${COMMUNICATION_STYLE_LABELS[profile.communicationStyle]}`);
  lines.push(`Appellativo preferito dall'utente: ${profile.preferredName || 'signore'}`);
  pushIf('Ruolo', profile.role);
  pushIf('Città / fuso orario', profile.cityTimezone);
  pushIf('Email lavoro', profile.email);
  pushIf('Azienda / brand', profile.companyName);
  pushIf('Settore', profile.sector);
  pushIf('Cosa offre', profile.offerings);
  pushIf('Clienti ideali', profile.idealClients);
  pushIf('Obiettivi principali', profile.goals);
  pushIf('Prezzi / budget', profile.pricingOrBudget);
  pushIf('KPI chiave', profile.kpis);
  pushIf('Team / persone chiave', profile.keyPeople);
  pushIf('Fornitori / partner', profile.suppliersOrPartners);
  pushIf('Regole approvazione', profile.approvalRules);
  pushIf('Orari lavorativi', profile.workingHours);
  pushIf('Giorni preferiti per call', profile.meetingDays);
  pushIf('Durata standard appuntamenti (min)', profile.defaultMeetingMinutes);
  pushIf('Fasce protette senza meeting', profile.protectedTime);
  pushIf('Quando chiamare davvero al telefono', profile.urgentCallCriteria);
  pushIf('Cose da NON fare mai', profile.neverDo);
  pushIf('Azioni permesse in autonomia', profile.autonomousDecisions);
  pushIf('Note libere utente', profile.extraContext);

  if (facts.length > 0) {
    lines.push('Fatti e appunti extra salvati dall’utente:');
    for (const fact of facts.slice(0, 40)) {
      lines.push(`  • [${FACT_CATEGORY_LABELS[fact.category]}] ${fact.title}: ${fact.content.slice(0, 500)}`);
    }
  }

  lines.push(`Completezza profilo attuale: ${gapReport.completenessPercent}%`);
  if (gapReport.missingItems.length > 0) {
    const top = gapReport.missingItems.slice(0, 5).map((m) => `${m.label} (${m.priority})`);
    lines.push(`Informazioni mancanti principali da chiedere con naturalezza quando utile: ${top.join(', ')}.`);
  } else {
    lines.push('Profilo completo: hai tutte le informazioni di base necessarie.');
  }

  return lines.join('\n').slice(0, 9000);
}

/**
 * Conservatively removes robotic "Signore" / "Sir" vocatives from assistant replies
 * without touching legitimate mentions like "il signore Rossi".
 */
export function stripRoboticHonorifics(text: string): string {
  if (!text) return text;
  let out = text.trim();

  // Leading vocative: "Signore, ecco..." / "Certamente, signore. Ecco..." / "Sì, sir, ..."
  out = out.replace(
    /^(?:((?:sì|si|certamente|subito|perfetto|ottimo|va bene|bene|certo|d'accordo|buongiorno|buonasera|salve|ciao|eccomi))[,:\s]+)?(?:signore|sir)(?:[,.:!—\-]+\s*|\s+(?=[A-ZÀ-Ü]))/i,
    (_full, opener?: string) => {
      if (!opener) return '';
      return `${opener}. `;
    }
  );

  // Leading "Certo. Ecco" cleanup if double punctuation occurred
  out = out.replace(/([.!?])\s*[,;:]\s*/g, '$1 ');

  // Trailing vocative: "..., signore." / "..., Sir!"
  out = out.replace(/,\s*(?:signore|sir)(?=[.!?]?\s*$)/i, '');

  // Capitalize first letter if we trimmed a leading word
  if (out.length > 0 && out[0] === out[0].toLowerCase() && /[a-zà-ü]/.test(out[0])) {
    out = out[0].toUpperCase() + out.slice(1);
  }

  return out.trim();
}
