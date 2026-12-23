/**
 * Isolated second-brain source registry ported from EricTechPro/jarvis (`secondbrain.mjs`).
 * Manages user-authorized Projects, Folders, Apps, and uploaded Files connected to A.D.A's neural core.
 * Enforces `_raw` read-only locks and `HANDS_OFF` app blocks by default.
 */

import { isHandsOffApp, isRawReadOnlyPath } from './safety';

export type BrainSourceCategory = 'project' | 'folder' | 'app' | 'file';

export const MAX_BRAIN_NODES = 100;

export interface FolderFileEntry {
  path: string;
  name: string;
  size: number;
  lastModified?: string;
  readable: boolean;
  status: 'read' | 'binary' | 'too_large' | 'blocked';
  content?: string;
  truncated?: boolean;
  reason?: string;
}

export interface BrainSourceNode {
  id: string;
  name: string;
  category: BrainSourceCategory;
  pathOrRef: string;
  summary?: string;
  content?: string;
  files?: FolderFileEntry[];
  lastSyncedAt?: string;
  enabled: boolean;
  readOnly: boolean;
  isStarter?: boolean;
  addedAt: string;
  lastAccessedAt?: string;
}

export interface AuthorizeSourceInput {
  name: string;
  category: BrainSourceCategory;
  pathOrRef: string;
  summary?: string;
  content?: string;
  readOnly?: boolean;
}

export interface AuthorizeSourceResult {
  allowed: boolean;
  reason?: string;
  forcedReadOnly: boolean;
  node?: BrainSourceNode;
}

export const DEFAULT_STARTER_SOURCES: BrainSourceNode[] = [
  {
    id: 'src-business-hub',
    name: 'Business Core',
    category: 'project',
    pathOrRef: 'Projects/Business_Core',
    summary: 'Strategia operativa, obiettivi trimestrali e KPI principali (esempio).',
    content: 'Obiettivi Q4: ottimizzare i tempi di consegna clienti del 20%, automatizzare briefing giornalieri e follow-up commerciali.',
    enabled: true,
    readOnly: false,
    isStarter: true,
    addedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'src-raw-notes',
    name: 'Note _raw',
    category: 'folder',
    pathOrRef: 'SecondBrain/_raw/notes',
    summary: 'Archivio sorgente protetto in sola lettura (esempio).',
    content: 'Raccolta appunti grezzi e verbali. J.A.R.V.I.S legge questo archivio ma non può sovrascriverlo.',
    enabled: true,
    readOnly: true,
    isStarter: true,
    addedAt: '2026-01-10T09:05:00.000Z',
  },
  {
    id: 'src-contracts',
    name: 'Preventivi & Clienti',
    category: 'folder',
    pathOrRef: 'Documents/Clienti/Preventivi',
    summary: 'Cartella preventivi attivi e richieste in lavorazione (esempio).',
    enabled: true,
    readOnly: true,
    isStarter: true,
    addedAt: '2026-01-10T09:10:00.000Z',
  },
  {
    id: 'src-cad-suite',
    name: 'CAD Studio',
    category: 'app',
    pathOrRef: 'App: J.A.R.V.I.S CAD Studio',
    summary: 'Modulo interno per prototipi 3D e file STL.',
    enabled: true,
    readOnly: false,
    isStarter: true,
    addedAt: '2026-01-10T09:15:00.000Z',
  },
  {
    id: 'src-crm-sheet',
    name: 'Piano_Settimanale.md',
    category: 'file',
    pathOrRef: 'Piano_Settimanale.md',
    summary: 'Priorità della settimana e scadenze rapide (esempio).',
    content: '# Piano Settimanale\n- Confermare riunione fornitore\n- Verificare stampa prototipo M12\n- Inviare riepilogo mensile',
    enabled: true,
    readOnly: false,
    isStarter: true,
    addedAt: '2026-01-10T09:20:00.000Z',
  },
];

export function canAuthorizeSource(input: AuthorizeSourceInput): AuthorizeSourceResult {
  const name = input.name.trim();
  const pathOrRef = input.pathOrRef.trim();

  if (!name) {
    return { allowed: false, forcedReadOnly: false, reason: 'Inserisci un nome valido per la risorsa.' };
  }
  if (!pathOrRef) {
    return { allowed: false, forcedReadOnly: false, reason: 'Inserisci un percorso, app o riferimento valido.' };
  }
  if (input.category === 'app' && (isHandsOffApp(name) || isHandsOffApp(pathOrRef))) {
    return {
      allowed: false,
      forcedReadOnly: false,
      reason: `Bloccata dai guardrail HANDS_OFF: "${name}" è un’app sensibile di sistema o password manager.`,
    };
  }

  const forcedReadOnly = isRawReadOnlyPath(pathOrRef) || isRawReadOnlyPath(name);
  const node: BrainSourceNode = {
    id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: input.category,
    pathOrRef,
    summary: input.summary?.trim() || undefined,
    content: input.content,
    enabled: true,
    readOnly: forcedReadOnly ? true : Boolean(input.readOnly),
    addedAt: new Date().toISOString(),
  };

  return {
    allowed: true,
    forcedReadOnly,
    node,
  };
}

export function searchAuthorizedSources(sources: BrainSourceNode[], query: string): BrainSourceNode[] {
  const q = query.trim().toLowerCase();
  const eligible = sources.filter(
    (s) => s.enabled && !(s.category === 'app' && (isHandsOffApp(s.name) || isHandsOffApp(s.pathOrRef)))
  );
  if (!q) return eligible;

  const terms = q.split(/\s+/).filter(Boolean);
  return eligible.filter((s) => {
    const fileHaystack = Array.isArray(s.files)
      ? s.files.map((f) => `${f.path} ${f.content || ''}`).join(' ')
      : '';
    const haystack = `${s.name} ${s.category} ${s.pathOrRef} ${s.summary || ''} ${s.content || ''} ${fileHaystack}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function buildBrainContextSummary(sources: BrainSourceNode[], maxCharsPerFile = 500): Array<{
  id: string;
  name: string;
  category: BrainSourceCategory;
  pathOrRef: string;
  readOnly: boolean;
  fileCount?: number;
  readableFileCount?: number;
  excerpt?: string;
}> {
  const eligible = sources
    .filter((s) => s.enabled && !(s.category === 'app' && (isHandsOffApp(s.name) || isHandsOffApp(s.pathOrRef))))
    .slice(0, MAX_BRAIN_NODES);

  const adaptiveLimit =
    eligible.length > 50 ? Math.min(maxCharsPerFile, 140) : eligible.length > 25 ? Math.min(maxCharsPerFile, 240) : maxCharsPerFile;

  return eligible.map((s) => {
    const files = Array.isArray(s.files) ? s.files : [];
    const rawText = s.content || s.summary || '';
    const excerpt = rawText.length > adaptiveLimit ? `${rawText.slice(0, adaptiveLimit)}…` : rawText;
    return {
      id: s.id,
      name: s.name,
      category: s.category,
      pathOrRef: s.pathOrRef,
      readOnly: s.readOnly,
      ...(files.length > 0
        ? {
            fileCount: files.length,
            readableFileCount: files.filter((f) => f.status === 'read').length,
          }
        : {}),
      excerpt: excerpt || undefined,
    };
  });
}
