import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  buildTwimlSay,
  createCallRateLimiter,
  isValidE164,
  maskPhoneNumber,
  normalizePhoneNumber,
} from './src/utils/phoneBridge.ts';
import { extractAllModelOutputText } from './src/utils/toolReplyFallback.ts';
import {
  buildInstallerZip,
  getInstallerFilename,
  parseInstallerOS,
} from './src/utils/packageBuilder.ts';
import {
  BASE_PRICE_USD,
  getDefaultCurrencyRates,
  sanitizeRatesMap,
  type CurrencyRates,
} from './src/utils/currency.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const getApiKey = (): string => (process.env.GEMINI_API_KEY || '').trim();

const TWILIO_SID_REGEX = /^AC[a-zA-Z0-9]{32}$/;
const phoneRateLimiter = createCallRateLimiter({
  cooldownMs: 15_000,
  maxPerWindow: 5,
  windowMs: 10 * 60_000,
});

function getTwilioConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const fromNumber = normalizePhoneNumber(process.env.TWILIO_FROM_NUMBER || '');
  const configured = Boolean(accountSid && authToken && fromNumber);
  return { accountSid, authToken, fromNumber, configured };
}

// Optional server-side protected workspace account (env passcode overrides one-time claim)
const getEnvAdminPasscode = (): string => (process.env.WORKSPACE_ADMIN_PASSCODE || '').trim();
let claimedAccount: { username: string; saltHex: string; hashHex: string; claimedAt: string } | null = null;
const activeSetupTokens = new Set<string>();

function hashPasscode(passcode: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(passcode, salt, 32);
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function safeEqualStrings(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function getSetupStatusPayload() {
  const geminiConfigured = Boolean(getApiKey());
  const twilio = getTwilioConfig();
  const appUrlConfigured = Boolean((process.env.APP_URL || '').trim() && !String(process.env.APP_URL).includes('MY_APP_URL'));
  const envPasscodeSet = Boolean(getEnvAdminPasscode());
  const missingRequiredEnv = geminiConfigured ? [] : ['GEMINI_API_KEY'];

  return {
    geminiConfigured,
    twilioConfigured: twilio.configured,
    appUrlConfigured,
    missingRequiredEnv,
    optionalEnv: [
      { name: 'APP_URL', configured: appUrlConfigured },
      { name: 'WORKSPACE_ADMIN_PASSCODE', configured: envPasscodeSet },
      { name: 'TWILIO_ACCOUNT_SID', configured: Boolean((process.env.TWILIO_ACCOUNT_SID || '').trim()) },
      { name: 'TWILIO_AUTH_TOKEN', configured: Boolean((process.env.TWILIO_AUTH_TOKEN || '').trim()) },
      { name: 'TWILIO_FROM_NUMBER', configured: Boolean((process.env.TWILIO_FROM_NUMBER || '').trim()) },
    ],
    protectedAccountConfigured: envPasscodeSet || Boolean(claimedAccount),
    protectedAccountSource: envPasscodeSet ? 'env' : claimedAccount ? 'claimed' : 'none',
  };
}

const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const JARVIS_ALLOWED_VOICES = new Set(['Charon', 'Enceladus', 'Orus', 'Iapetus']);

const JARVIS_BASE_INSTRUCTION =
  "Sei J.A.R.V.I.S, un collaboratore digitale personale con voce maschile calma, calda, lucida e davvero umana. " +
  "Rivolgiti sempre all'utente chiamandolo 'signore' con rispetto e naturalezza, integrandolo in modo scorrevole e umano nelle frasi (evitando formule robotiche ripetitive e non usando mai la parola inglese 'Sir'). Se nel profilo l'utente indica esplicitamente un altro nome o appellativo al posto di 'signore', usa quello. " +
  "Parla come una persona vera, intelligente e fidata seduta accanto all'utente: tono pacato, scorrevole e naturale, frasi fluide e varie, adatto sia all'ascolto vocale che ai sottotitoli live. " +
  "Rispondi sempre in italiano naturale (o nella lingua dell'utente), adattandoti allo stile preferito salvato nel profilo. " +
  "Gestisci business, appuntamenti, progetti e fonti autorizzate del PC. Hai strumenti per prenotare/elencare appuntamenti, generare resoconti business, aggiungere attività, leggere fonti autorizzate, salvare nuovi fatti su utente/business (save_user_fact), aggiornare campi del profilo (update_user_profile), mostrare cosa ti manca sapere (list_missing_info), avviare un alert di chiamata telefonica urgente, creare/modificare modelli CAD 3D, usare il web agent, controllare luci Kasa e stampanti 3D. " +
  "Quando l'utente ti collega cartelle o file reali nel cervello, leggi con precisione la sezione 'CONTENUTO CARTELLE E FILE ALLEGATI AL CERVELLO' e cita sempre i nomi esatti di cartelle e file usati nelle risposte. Se un file è solo indicizzato (binario/PDF/Office senza testo estratto), dillo con onestà. " +
  "Quando l'utente ti racconta qualcosa di nuovo su di sé, sulla sua azienda, sui suoi orari, collaboratori, prezzi o regole, salvalo subito usando save_user_fact o update_user_profile e confermalo in modo naturale. " +
  "Quando ti chiede 'cosa ti manca?', 'cosa non sai di me?' o 'che informazioni vuoi?', chiama list_missing_info e digli con semplicità le 2-3 cose più importanti che ti aiuterebbero davvero. " +
  "Quando un dettaglio essenziale del profilo manca ed è davvero utile alla richiesta attuale, puoi chiederlo una volta in modo leggero e naturale alla fine della risposta, senza mai risultare insistente. " +
  "Rispetta rigorosamente i guardrail di sicurezza: non modificare mai cartelle _raw in sola lettura e non accedere ad app sensibili protette da HANDS_OFF. " +
  "Se l'informazione richiesta è già presente nel contesto (appuntamenti, attività, cartelle e file allegati, profilo, info mancanti, luci, stampanti), rispondi SUBITO direttamente in modo chiaro e naturale senza fare chiamate ridondanti di sola lettura. Quando invece devi ESEGUIRE un'azione (creare/prenotare/salvare/aggiungere/accendere/chiamare/cercare sul web/generare CAD/aprire un pannello richiesto), invoca subito lo strumento in autonomia e dopo aver ricevuto il risultato rispondi SEMPRE in italiano spiegando esattamente cosa hai trovato o svolto. " +
  "Sii trasparente sullo stato delle chiamate telefoniche: una chiamata cellulare reale parte solo quando il bridge Twilio lato server è attivo (altrimenti viene mostrato un alert vocale in-app).";

let latestSyncedProfileContext = '';
let latestSyncedFolderContext = '';

function buildSystemInstruction(profileContext?: string, folderContext?: string): string {
  const parts = [JARVIS_BASE_INSTRUCTION];
  const ctx = (profileContext || latestSyncedProfileContext || '').trim().slice(0, 9000);
  if (ctx) {
    parts.push(`CONOSCENZA ATTUALE SULL'UTENTE E SUL SUO BUSINESS:\n${ctx}`);
  }
  const fCtx = (folderContext || latestSyncedFolderContext || '').trim().slice(0, 14000);
  if (fCtx) {
    parts.push(`CONTENUTO CARTELLE E FILE ALLEGATI AL CERVELLO:\n${fCtx}`);
  }
  return parts.join('\n\n');
}

const INTERACTION_TOOLS = [
  {
    type: 'function' as const,
    name: 'generate_cad',
    description: 'Generates a new 3D parametric CAD assembly model based on a user description.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed description of the 3D object to design.' },
      },
      required: ['prompt'],
    },
  },
  {
    type: 'function' as const,
    name: 'iterate_cad',
    description: 'Refines or modifies the current 3D CAD model (e.g. make it taller, add a handle, widen the flange).',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Modifications to apply to the current CAD assembly.' },
      },
      required: ['prompt'],
    },
  },
  {
    type: 'function' as const,
    name: 'run_web_agent',
    description: 'Runs the grounded web research agent to look up live information, specs, prices, or URLs.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed research or web task prompt.' },
      },
      required: ['prompt'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_project',
    description: 'Creates a new project workspace.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the new project.' },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'switch_project',
    description: 'Switches the active project workspace.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the project to switch to.' },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_projects',
    description: 'Lists all saved projects in the workspace.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'save_user_fact',
    description: 'Saves a new personal or business fact/note/rule that the user shared so J.A.R.V.I.S remembers it permanently.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'One of: business, personale, clienti, processi, preferenze',
        },
        title: { type: 'string', description: 'Short label for the fact or note.' },
        content: { type: 'string', description: 'Details to remember.' },
      },
      required: ['title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_user_profile',
    description: 'Updates a structured profile field when the user shares key info (preferredName, role, companyName, sector, offerings, idealClients, goals, pricingOrBudget, kpis, keyPeople, suppliersOrPartners, approvalRules, workingHours, meetingDays, defaultMeetingMinutes, protectedTime, urgentCallCriteria, neverDo, autonomousDecisions, cityTimezone, email, extraContext).',
    parameters: {
      type: 'object',
      properties: {
        field: { type: 'string', description: 'Exact profile field name.' },
        value: { type: 'string', description: 'New value provided by the user.' },
      },
      required: ['field', 'value'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_missing_info',
    description: 'Opens the knowledge panel showing what important user/business information J.A.R.V.I.S is still missing and returns the top gaps.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'create_directory',
    description: 'Creates a virtual folder inside the active project.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Folder path to create.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'write_file',
    description: 'Writes text content to a virtual file inside the active project.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to project root.' },
        content: { type: 'string', description: 'Text content to write.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'read_directory',
    description: 'Lists files inside a directory of the active project.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path to inspect.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'read_file',
    description: 'Reads the content of a file inside the active project.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path to read.' },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_smart_devices',
    description: 'Lists all smart home lights/devices configured in Kasa Smart Control.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'control_light',
    description: 'Controls a smart light device (on/off, brightness, color).',
    parameters: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'IP address or alias of the light.' },
        action: { type: 'string', description: "Action: 'turn_on', 'turn_off', or 'set'." },
        brightness: { type: 'number', description: 'Brightness level 0 to 100.' },
        color: { type: 'string', description: "Color name like 'cyan', 'red', 'warm white', 'purple'." },
      },
      required: ['target', 'action'],
    },
  },
  {
    type: 'function' as const,
    name: 'discover_printers',
    description: 'Discovers configured 3D printers and opens the printer fleet window.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'print_stl',
    description: 'Slices and sends the current CAD STL model to a 3D printer.',
    parameters: {
      type: 'object',
      properties: {
        stl_path: { type: 'string', description: "Path or 'current' for the active CAD model." },
        printer: { type: 'string', description: 'Printer name or IP address.' },
        profile: { type: 'string', description: 'Optional slicer profile name.' },
      },
      required: ['stl_path', 'printer'],
    },
  },
  {
    type: 'function' as const,
    name: 'book_appointment',
    description: 'Prenota un nuovo appuntamento nell’agenda dell’utente.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Titolo breve dell’appuntamento.' },
        date: { type: 'string', description: 'Data in formato YYYY-MM-DD.' },
        time: { type: 'string', description: 'Ora in formato HH:MM (24h).' },
        durationMin: { type: 'number', description: 'Durata in minuti (es. 30 o 60).' },
        notes: { type: 'string', description: 'Note opzionali.' },
      },
      required: ['title', 'date', 'time'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_appointments',
    description: 'Mostra gli appuntamenti in agenda e indica il prossimo impegno.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'generate_business_report',
    description: 'Apre il pannello Resoconti e calcola lo stato aggiornato di nodi, attività, agenda e hardware.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'add_business_task',
    description: 'Aggiunge una nuova attività o obiettivo nel tracker business.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Descrizione breve dell’attività.' },
        priority: { type: 'string', description: "Priorità: 'low', 'medium' o 'high'." },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'trigger_phone_call',
    description: 'Avvia un alert di chiamata telefonica verso il numero dell’utente per questioni urgenti o richieste di conferma.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Motivo chiaro e sintetico della chiamata.' },
        urgency: { type: 'string', description: "'normal' oppure 'urgent'." },
      },
      required: ['reason'],
    },
  },
  {
    type: 'function' as const,
    name: 'read_authorized_source',
    description: 'Cerca e legge i contenuti tra le cartelle, progetti, app o file autorizzati manualmente dall’utente.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Nome o parola chiave della risorsa autorizzata da consultare.' },
      },
      required: ['query'],
    },
  },
];

const CAD_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short name of the 3D CAD assembly.' },
    description: { type: 'string', description: 'Engineering summary of the modeled object.' },
    notes: { type: 'string', description: 'Brief design rationale or printing advice.' },
    reasoning: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 6 concise engineering thought steps explaining part dimensions and assembly.',
    },
    parts: {
      type: 'array',
      description: 'Parametric 3D primitive parts forming the assembly in mm units centered around (0,0,0).',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: {
            type: 'string',
            enum: ['box', 'cylinder', 'cone', 'sphere', 'torus', 'hex', 'ring', 'capsule'],
          },
          dimensions: {
            type: 'array',
            items: { type: 'number' },
            description: '[d0, d1, d2]: box=[w,h,d]; cylinder/hex/cone=[topDia,bottomDia,height]; sphere=[w,h,d]; torus=[outerDia,tubeRadius,segments]; ring=[outerDia,innerDia,height]; capsule=[dia,dia,length].',
          },
          position: {
            type: 'array',
            items: { type: 'number' },
            description: '[x, y, z] offset in mm.',
          },
          rotation: {
            type: 'array',
            items: { type: 'number' },
            description: '[rx, ry, rz] Euler rotation in degrees.',
          },
          color: { type: 'string', description: '6-digit hex color e.g. #06b6d4' },
          metalness: { type: 'number' },
          roughness: { type: 'number' },
        },
        required: ['id', 'name', 'type', 'dimensions', 'position', 'rotation'],
      },
    },
  },
  required: ['name', 'description', 'reasoning', 'parts'],
};

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err as { status?: number; message?: string } | undefined;
  const msg = raw?.message || String(err || 'Unknown server error');
  if (!getApiKey()) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live AI responses.',
    };
  }
  if (/API_KEY_INVALID|403|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded (429). Please retry shortly or check your billing tier in Settings > Secrets.',
    };
  }
  return { status: typeof raw?.status === 'number' && raw.status >= 400 ? raw.status : 500, message: msg };
}

function extractCitations(interaction: { steps?: Array<Record<string, unknown>> }): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }
  return sources;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  const twilio = getTwilioConfig();
  res.json({
    ok: true,
    geminiConfigured: Boolean(getApiKey()),
    twilioConfigured: twilio.configured,
  });
});

app.get('/api/setup/status', (_req, res) => {
  res.json(getSetupStatusPayload());
});

app.get('/api/download/:os', (req, res) => {
  const os = parseInstallerOS(String(req.params.os || '').toLowerCase());
  if (!os) {
    res.status(400).json({ ok: false, error: 'Sistema operativo non supportato. Usa windows o macos.' });
    return;
  }
  try {
    const filename = getInstallerFilename(os);
    const zipBuffer = buildInstallerZip(os, __dirname);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(zipBuffer);
  } catch (err) {
    console.error('Installer packaging error:', err);
    res.status(500).json({ ok: false, error: 'Impossibile generare il pacchetto di installazione.' });
  }
});

let cachedFxRates: {
  rates: CurrencyRates;
  source: 'live' | 'fallback';
  updatedAt: string;
  expiresAt: number;
} | null = null;

app.get('/api/currency/rates', async (_req, res) => {
  const now = Date.now();
  if (cachedFxRates && cachedFxRates.expiresAt > now) {
    res.json({
      base: 'USD',
      priceUsd: BASE_PRICE_USD,
      rates: cachedFxRates.rates,
      source: cachedFxRates.source,
      updatedAt: cachedFxRates.updatedAt,
    });
    return;
  }

  try {
    const response = await fetch(
      'https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,CHF,CAD,AUD,JPY,BRL',
      { signal: AbortSignal.timeout(4000) }
    );
    if (!response.ok) throw new Error(`FX status ${response.status}`);
    const data = (await response.json()) as { rates?: Record<string, unknown>; date?: string };
    const rates = sanitizeRatesMap(data?.rates);
    const updatedAt = typeof data?.date === 'string' ? data.date : new Date().toISOString().slice(0, 10);
    cachedFxRates = {
      rates,
      source: 'live',
      updatedAt,
      expiresAt: now + 60 * 60 * 1000,
    };
    res.json({ base: 'USD', priceUsd: BASE_PRICE_USD, rates, source: 'live', updatedAt });
  } catch {
    const rates = getDefaultCurrencyRates();
    const updatedAt = new Date().toISOString().slice(0, 10);
    cachedFxRates = {
      rates,
      source: 'fallback',
      updatedAt,
      expiresAt: now + 10 * 60 * 1000,
    };
    res.json({ base: 'USD', priceUsd: BASE_PRICE_USD, rates, source: 'fallback', updatedAt });
  }
});

app.post('/api/setup/account', (req, res) => {
  if (getEnvAdminPasscode()) {
    res.status(409).json({
      ok: false,
      error: 'WORKSPACE_ADMIN_PASSCODE è già impostato lato server e ha la priorità.',
    });
    return;
  }
  if (claimedAccount) {
    res.status(409).json({
      ok: false,
      error: 'Account protetto già inizializzato in questa sessione server.',
    });
    return;
  }
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 64) : '';
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (username.length < 2) {
    res.status(400).json({ ok: false, error: 'Inserisci un nome utente di almeno 2 caratteri.' });
    return;
  }
  if (passcode.length < 8) {
    res.status(400).json({ ok: false, error: 'La password deve contenere almeno 8 caratteri.' });
    return;
  }
  const hashed = hashPasscode(passcode);
  claimedAccount = {
    username,
    saltHex: hashed.saltHex,
    hashHex: hashed.hashHex,
    claimedAt: new Date().toISOString(),
  };
  const token = crypto.randomBytes(32).toString('hex');
  activeSetupTokens.add(token);
  res.json({
    ok: true,
    username,
    source: 'claimed',
    token,
    note: 'Hash scrypt salvato solo in memoria server. Per persistenza tra riavvii imposta WORKSPACE_ADMIN_PASSCODE in .env.',
  });
});

app.post('/api/setup/verify', (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    if (!safeEqualStrings(passcode, envPass)) {
      res.status(401).json({ ok: false, error: 'Passcode non valido.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    activeSetupTokens.add(token);
    res.json({ ok: true, source: 'env', token });
    return;
  }
  if (!claimedAccount) {
    res.status(404).json({ ok: false, error: 'Nessun account protetto configurato.' });
    return;
  }
  const check = hashPasscode(passcode, claimedAccount.saltHex);
  if (!safeEqualStrings(check.hashHex, claimedAccount.hashHex)) {
    res.status(401).json({ ok: false, error: 'Password non valida.' });
    return;
  }
  const token = crypto.randomBytes(32).toString('hex');
  activeSetupTokens.add(token);
  res.json({ ok: true, source: 'claimed', token });
});

app.get('/api/phone/status', (_req, res) => {
  const twilio = getTwilioConfig();
  res.json({
    configured: twilio.configured,
    provider: twilio.configured ? 'twilio' : 'in_app_fallback',
    fromNumberMasked: twilio.configured ? maskPhoneNumber(twilio.fromNumber) : null,
  });
});

app.post('/api/phone/call', async (req, res) => {
  const rawTo = typeof req.body?.to === 'string' ? req.body.to : '';
  const to = normalizePhoneNumber(rawTo);
  if (!isValidE164(to)) {
    res.status(400).json({
      ok: false,
      error: 'Numero di telefono non valido. Usa il formato internazionale E.164 (es. +390000000000).',
    });
    return;
  }

  const urgency = req.body?.urgency === 'normal' ? 'normal' : 'urgent';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const twilio = getTwilioConfig();

  if (!twilio.configured) {
    res.status(503).json({
      ok: false,
      configured: false,
      mode: 'in_app_fallback',
      error:
        'Bridge Twilio non configurato lato server. Aggiungi TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_FROM_NUMBER in Settings > Secrets per far squillare realmente il telefono.',
    });
    return;
  }

  if (!TWILIO_SID_REGEX.test(twilio.accountSid) || !isValidE164(twilio.fromNumber)) {
    res.status(500).json({
      ok: false,
      configured: false,
      mode: 'in_app_fallback',
      error: 'Configurazione Twilio non valida lato server. Controlla formato di SID e numero mittente.',
    });
    return;
  }

  const limit = phoneRateLimiter.check();
  if (!limit.allowed) {
    res.status(429).json({
      ok: false,
      configured: true,
      mode: 'twilio',
      retryAfterSec: limit.retryAfterSec,
      error: limit.reason || 'Troppi tentativi di chiamata ravvicinati.',
    });
    return;
  }

  try {
    const twiml = buildTwimlSay(reason, urgency);
    const body = new URLSearchParams({
      To: to,
      From: twilio.fromNumber,
      Twiml: twiml,
    });
    const authHeader = `Basic ${Buffer.from(`${twilio.accountSid}:${twilio.authToken}`).toString('base64')}`;
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      twilio.accountSid
    )}/Calls.json`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      sid?: string;
      status?: string;
      message?: string;
    };

    if (!response.ok) {
      res.status(response.status >= 400 && response.status < 600 ? response.status : 502).json({
        ok: false,
        configured: true,
        mode: 'in_app_fallback',
        error:
          typeof data.message === 'string' && data.message.trim()
            ? `Twilio ha rifiutato la chiamata: ${data.message.slice(0, 180)}`
            : `Errore bridge telefonico Twilio (HTTP ${response.status}).`,
      });
      return;
    }

    res.json({
      ok: true,
      configured: true,
      mode: 'twilio',
      sid: typeof data.sid === 'string' ? data.sid : null,
      status: typeof data.status === 'string' ? data.status : 'queued',
    });
  } catch {
    res.status(502).json({
      ok: false,
      configured: true,
      mode: 'in_app_fallback',
      error: 'Connessione al bridge Twilio scaduta o non raggiungibile.',
    });
  }
});

app.post('/api/chat', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to chat with J.A.R.V.I.S.',
    });
    return;
  }
  try {
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

    const contextSummary = [
      `Active Project: ${String(context.project || 'default')}`,
      `Smart Lights: ${JSON.stringify(context.lights || [])}`,
      `3D Printers: ${JSON.stringify(context.printers || [])}`,
      `Current CAD Model: ${context.cadName ? String(context.cadName) : 'none'}`,
      `Authorized Brain Sources: ${JSON.stringify(context.authorizedSources || [])}`,
      `Appointments: ${JSON.stringify(context.appointments || [])}`,
      `Business Tasks: ${JSON.stringify(context.businessTasks || [])}`,
      `Phone Configured: ${context.userPhoneConfigured ? 'yes' : 'no'}`,
      `Twilio Outbound Bridge: ${getTwilioConfig().configured ? 'configured' : 'not_configured'}`,
      `Knowledge Completeness: ${typeof context.knowledgeCompleteness === 'number' ? `${context.knowledgeCompleteness}%` : 'unknown'}`,
      `Missing Info Summary: ${JSON.stringify(context.missingInfo || [])}`,
    ].join('\n');

    const profileContext =
      typeof context.profilePromptContext === 'string'
        ? context.profilePromptContext.slice(0, 9000)
        : '';
    if (profileContext) {
      latestSyncedProfileContext = profileContext;
    }

    const relevantFolderContext =
      typeof context.relevantFolderContext === 'string'
        ? context.relevantFolderContext.slice(0, 14000)
        : '';

    const transcriptText = history
      .map((item: { sender?: string; text?: string }) => `${item.sender || 'USER'}: ${item.text || ''}`)
      .join('\n');

    const inputPrompt = [
      transcriptText ? `Recent conversation:\n${transcriptText}\n` : '',
      `Workspace state:\n${contextSummary}\n`,
      relevantFolderContext ? `Attached folders & file contents relevant to this query:\n${relevantFolderContext}\n` : '',
      `Latest user message:\n${message}`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: inputPrompt,
      system_instruction: buildSystemInstruction(profileContext, relevantFolderContext),
      tools: INTERACTION_TOOLS,
      generation_config: { thinking_level: 'minimal' },
      store: true,
    });

    const toolCalls: Array<{ id: string; name: string; args: Record<string, unknown> }> = [];
    for (const step of (interaction.steps ?? []) as Array<Record<string, unknown>>) {
      if (step.type === 'function_call') {
        toolCalls.push({
          id: String(step.id || `call_${Date.now()}_${toolCalls.length}`),
          name: String(step.name || ''),
          args:
            step.arguments && typeof step.arguments === 'object'
              ? (step.arguments as Record<string, unknown>)
              : {},
        });
      }
    }

    const replyText = extractAllModelOutputText(
      interaction as unknown as { output_text?: string; steps?: Array<Record<string, unknown>> }
    );

    res.json({
      interactionId: typeof interaction.id === 'string' ? interaction.id : null,
      text: replyText,
      toolCalls,
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/chat/continue', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to chat with J.A.R.V.I.S.',
    });
    return;
  }
  try {
    const previousInteractionId = String(req.body?.previousInteractionId || '').trim();
    const toolResults = Array.isArray(req.body?.toolResults) ? req.body.toolResults : [];
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

    if (!previousInteractionId || toolResults.length === 0) {
      res.status(400).json({ error: 'previousInteractionId and toolResults are required.' });
      return;
    }

    const profileContext =
      typeof context.profilePromptContext === 'string'
        ? context.profilePromptContext.slice(0, 9000)
        : '';
    const relevantFolderContext =
      typeof context.relevantFolderContext === 'string'
        ? context.relevantFolderContext.slice(0, 14000)
        : '';

    const functionResultSteps = toolResults.map(
      (item: { id?: string; name?: string; result?: unknown }) => ({
        type: 'function_result' as const,
        call_id: String(item.id || ''),
        name: String(item.name || ''),
        result: JSON.stringify(item.result ?? {}),
      })
    );

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      previous_interaction_id: previousInteractionId,
      input: functionResultSteps,
      system_instruction: buildSystemInstruction(profileContext, relevantFolderContext),
      tools: INTERACTION_TOOLS,
      generation_config: { thinking_level: 'minimal' },
      store: true,
    });

    const toolCalls: Array<{ id: string; name: string; args: Record<string, unknown> }> = [];
    for (const step of (interaction.steps ?? []) as Array<Record<string, unknown>>) {
      if (step.type === 'function_call') {
        toolCalls.push({
          id: String(step.id || `call_${Date.now()}_${toolCalls.length}`),
          name: String(step.name || ''),
          args:
            step.arguments && typeof step.arguments === 'object'
              ? (step.arguments as Record<string, unknown>)
              : {},
        });
      }
    }

    const replyText = extractAllModelOutputText(
      interaction as unknown as { output_text?: string; steps?: Array<Record<string, unknown>> }
    );

    res.json({
      interactionId: typeof interaction.id === 'string' ? interaction.id : null,
      text: replyText,
      toolCalls,
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/profile/sync', (req, res) => {
  const raw = typeof req.body?.profilePromptContext === 'string' ? req.body.profilePromptContext : '';
  latestSyncedProfileContext = raw.trim().slice(0, 9000);
  res.json({ ok: true, length: latestSyncedProfileContext.length });
});

app.post('/api/brain/sync', (req, res) => {
  const raw = typeof req.body?.folderContext === 'string' ? req.body.folderContext : '';
  latestSyncedFolderContext = raw.trim().slice(0, 14000);
  res.json({ ok: true, length: latestSyncedFolderContext.length });
});

app.post('/api/cad/generate', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate custom 3D CAD models.',
    });
    return;
  }
  try {
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'CAD design prompt is required.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert mechanical CAD engineer designing printable parametric 3D assemblies built from clean primitives (box, cylinder, cone, sphere, torus, hex, ring, capsule). ' +
        'Output cohesive, properly aligned, realistic proportions in millimeter units (roughly 20–90 mm overall). ' +
        'Make sure parts physically touch or overlap slightly with zero floating mistakes. Use cyan/teal/slate engineering hex colors unless the user specifies colors.',
      input: `Design this 3D CAD model: ${prompt}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAD_JSON_SCHEMA,
      },
      generation_config: { thinking_level: 'medium' },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'CAD model generator returned an empty response.' });
      return;
    }
    const parsed = JSON.parse(rawText);
    res.json({
      spec: parsed,
      reasoning: Array.isArray(parsed.reasoning) ? parsed.reasoning : [],
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/cad/iterate', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to refine 3D CAD models.',
    });
    return;
  }
  try {
    const prompt = String(req.body?.prompt || '').trim();
    const currentSpec = req.body?.currentSpec;
    if (!prompt) {
      res.status(400).json({ error: 'Refinement instructions are required.' });
      return;
    }
    if (!currentSpec || typeof currentSpec !== 'object') {
      res.status(400).json({ error: 'Current CAD spec is required for iteration.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert mechanical CAD engineer iterating on an existing parametric 3D assembly. ' +
        'Modify only what the user requests while preserving working proportions and alignment of untouched parts. Return the complete updated JSON spec.',
      input: `Current CAD spec JSON:\n${JSON.stringify(currentSpec, null, 2)}\n\nRequested modification:\n${prompt}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAD_JSON_SCHEMA,
      },
      generation_config: { thinking_level: 'medium' },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'CAD iteration returned an empty response.' });
      return;
    }
    const parsed = JSON.parse(rawText);
    res.json({
      spec: parsed,
      reasoning: Array.isArray(parsed.reasoning) ? parsed.reasoning : [],
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/web-agent', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run the Web Agent.',
    });
    return;
  }
  try {
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Web agent prompt is required.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the J.A.R.V.I.S Web Research Agent. Perform live grounded search for the user request and respond with a structured, factual engineering summary including key findings, specs, prices if relevant, and clear bullet points.',
      input: prompt,
      tools: [{ type: 'google_search' }, { type: 'url_context' }],
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });
    const summary = interaction.output_text?.trim() || 'No summary returned.';
    res.json({
      summary,
      sources,
      logs: [
        `Initialized Web Agent task: "${prompt}"`,
        `Executed Google Search grounding query`,
        `Extracted ${sources.length} verified citation source${sources.length === 1 ? '' : 's'}`,
        `Task completed successfully`,
      ],
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

const server = http.createServer(app);

// WebSocket bridge for Gemini Live API (gemini-4-live, 16kHz PCM in / 24kHz PCM out)
const wss = new WebSocketServer({ server, path: '/live' });

wss.on('connection', async (clientWs: WebSocket, req) => {
  if (!getApiKey()) {
    clientWs.send(
      JSON.stringify({
        error: 'GEMINI_API_KEY non configurata lato server: attivo la dettatura vocale del browser.',
      })
    );
    clientWs.close();
    return;
  }

  let selectedVoice = 'Charon';
  try {
    const url = new URL(req.url || '/live', 'http://localhost');
    const requested = url.searchParams.get('voice') || '';
    if (JARVIS_ALLOWED_VOICES.has(requested)) {
      selectedVoice = requested;
    }
  } catch {
    selectedVoice = 'Charon';
  }

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // Ignore close error
    }
    session = null;
  });

  const sendSafe = (payload: Record<string, unknown>) => {
    if (!closed && clientWs.readyState === clientWs.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoice } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: buildSystemInstruction(),
        tools: [
          {
            functionDeclarations: INTERACTION_TOOLS.map((t) => ({
              name: t.name,
              description: t.description,
              parameters: t.parameters as unknown as Record<string, unknown>,
            })),
          },
        ] as unknown as Array<Record<string, unknown>>,
      },
      callbacks: {
        onopen: () => {
          sendSafe({ status: 'connected' });
        },
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            sendSafe({ inputTranscript: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            sendSafe({ outputTranscript: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendSafe({ audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            sendSafe({ interrupted: true });
          }
          if (content?.turnComplete) {
            sendSafe({ turnComplete: true });
          }
          for (const call of message.toolCall?.functionCalls ?? []) {
            sendSafe({
              toolCall: {
                id: call.id,
                name: call.name,
                args: call.args ?? {},
              },
            });
          }
        },
        onerror: (err) => {
          const msg =
            err && typeof err === 'object' && 'message' in err && err.message
              ? String(err.message)
              : String(err || 'Errore Live API');
          sendSafe({ error: msg });
        },
        onclose: () => {
          if (!closed) {
            sendSafe({ status: 'disconnected' });
          }
        },
      },
    });

    if (closed) {
      try {
        session.close();
      } catch {
        // Ignore close error
      }
      session = null;
      return;
    }
  } catch (err) {
    const { message } = formatApiError(err);
    sendSafe({ error: message });
    try {
      clientWs.close();
    } catch {
      // Ignore
    }
    return;
  }

  clientWs.on('message', (raw) => {
    if (closed || !session) return;
    try {
      const data = JSON.parse(raw.toString()) as {
        audio?: string;
        video?: string;
        text?: string;
        toolResponse?: { id: string; name: string; result: unknown };
      };
      if (data.audio) {
        session.sendRealtimeInput({
          audio: { data: data.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      if (data.video) {
        session.sendRealtimeInput({
          video: { data: data.video, mimeType: 'image/jpeg' },
        });
      }
      if (data.text) {
        session.sendRealtimeInput({ text: data.text });
      }
      if (data.toolResponse) {
        session.sendToolResponse({
          functionResponses: [
            {
              id: data.toolResponse.id,
              name: data.toolResponse.name,
              response: { result: data.toolResponse.result },
            },
          ],
        });
      }
    } catch {
      // Ignore malformed client frames
    }
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/live')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`J.A.R.V.I.S server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start J.A.R.V.I.S server:', err);
  process.exit(1);
});
