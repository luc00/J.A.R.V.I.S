/**
 * Pure client-side folder indexing, text extraction filtering, safety checks,
 * and smart retrieval helpers so J.A.R.V.I.S can genuinely read attached PC folders.
 */

import { isHandsOffApp, isRawReadOnlyPath } from './safety';
import type { BrainSourceNode, FolderFileEntry } from './secondbrain';

export interface RawFolderFileInput {
  relativePath: string;
  name: string;
  size: number;
  lastModified?: number;
  mimeType?: string;
  textContent?: string;
}

export const READABLE_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'xml',
  'yaml',
  'yml',
  'log',
  'ini',
  'cfg',
  'conf',
  'html',
  'htm',
  'css',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'sql',
  'sh',
  'bat',
  'ps1',
  'rtf',
  'ics',
  'vcf',
  'svg',
  'toml',
]);

export const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '__pycache__',
  '.venv',
  'venv',
  '.next',
  '.cache',
  '$recycle.bin',
  'system volume information',
]);

export const IGNORED_FILENAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

export const MAX_FILES_PER_FOLDER = 250;
export const MAX_READABLE_FILE_BYTES = 512 * 1024; // 512 KB
export const MAX_CHARS_PER_FILE = 12_000;
export const MAX_TOTAL_CHARS_PER_FOLDER = 120_000;

const SENSITIVE_NAME_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.kdbx$/i,
  /\.pfx$/i,
  /\.p12$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /credentials\.json$/i,
  /secrets?\.(json|yaml|yml|toml|txt|ini)$/i,
  /password(s)?\.(txt|csv|xlsx|json|kdbx)$/i,
];

export function getFileExtension(filename: string): string {
  const clean = filename.trim().toLowerCase();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1);
}

export function normalizeRelativePath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .replace(/\/+/g, '/')
    .trim();
}

export function isIgnoredFolderPath(relativePath: string): boolean {
  const norm = normalizeRelativePath(relativePath).toLowerCase();
  if (!norm) return true;
  const parts = norm.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  const filename = parts[parts.length - 1];
  if (IGNORED_FILENAMES.has(filename)) return true;
  return parts.some((p) => IGNORED_SEGMENTS.has(p));
}

export function isSensitiveSystemPath(relativePath: string): boolean {
  const norm = normalizeRelativePath(relativePath);
  const parts = norm.split('/').filter(Boolean);
  if (parts.some((p) => p.toLowerCase() === '.ssh' || p.toLowerCase() === '.gnupg')) {
    return true;
  }
  const filename = parts[parts.length - 1] || '';
  return SENSITIVE_NAME_PATTERNS.some((re) => re.test(filename));
}

export function isReadableTextFile(filename: string, mimeType?: string): boolean {
  const ext = getFileExtension(filename);
  if (ext && READABLE_EXTENSIONS.has(ext)) return true;
  if (mimeType && /^text\//i.test(mimeType)) return true;
  if (mimeType && /(json|xml|javascript|csv|yaml)/i.test(mimeType)) return true;
  // Common extensionless plain text notes
  const base = filename.trim().toLowerCase();
  return base === 'readme' || base === 'license' || base === 'todo' || base === 'note';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatItalianDate(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    return new Date(ts).toLocaleDateString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function buildFolderNodeFromEntries(
  folderName: string,
  entries: RawFolderFileInput[],
  options?: {
    readOnly?: boolean;
    existingId?: string;
    pathLabel?: string;
    nowIso?: string;
  }
): {
  node: BrainSourceNode;
  totalFound: number;
  readCount: number;
  binaryCount: number;
  blockedCount: number;
  ignoredCount: number;
  truncatedFileCount: number;
} {
  const cleanName = folderName.trim() || 'Cartella locale';
  const nowIso = options?.nowIso || new Date().toISOString();
  const forcedReadOnly = isRawReadOnlyPath(cleanName) || isRawReadOnlyPath(options?.pathLabel || '');
  const readOnly = forcedReadOnly ? true : options?.readOnly !== false;

  let ignoredCount = 0;
  let blockedCount = 0;
  let readCount = 0;
  let binaryCount = 0;
  let truncatedFileCount = 0;
  let totalCharsUsed = 0;

  const files: FolderFileEntry[] = [];
  const validEntries = entries.filter((entry) => {
    const norm = normalizeRelativePath(entry.relativePath || entry.name);
    if (isIgnoredFolderPath(norm)) {
      ignoredCount += 1;
      return false;
    }
    return true;
  });

  // Sort deterministically: readable files first, then alphabetical path
  validEntries.sort((a, b) => {
    const ra = isReadableTextFile(a.name, a.mimeType) ? 0 : 1;
    const rb = isReadableTextFile(b.name, b.mimeType) ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return normalizeRelativePath(a.relativePath).localeCompare(normalizeRelativePath(b.relativePath), 'it');
  });

  const cappedEntries = validEntries.slice(0, MAX_FILES_PER_FOLDER);
  const droppedCount = Math.max(0, validEntries.length - cappedEntries.length);

  for (const entry of cappedEntries) {
    const relPath = normalizeRelativePath(entry.relativePath || entry.name);
    const modifiedIso =
      entry.lastModified && Number.isFinite(entry.lastModified)
        ? new Date(entry.lastModified).toISOString()
        : undefined;

    if (isSensitiveSystemPath(relPath)) {
      blockedCount += 1;
      files.push({
        path: relPath,
        name: entry.name,
        size: entry.size,
        lastModified: modifiedIso,
        readable: false,
        status: 'blocked',
        reason: 'Protetto dai guardrail HANDS_OFF (file sensibile/credenziali).',
      });
      continue;
    }

    const canRead = isReadableTextFile(entry.name, entry.mimeType);
    if (!canRead) {
      binaryCount += 1;
      const ext = getFileExtension(entry.name).toUpperCase();
      files.push({
        path: relPath,
        name: entry.name,
        size: entry.size,
        lastModified: modifiedIso,
        readable: false,
        status: 'binary',
        reason: ext
          ? `Formato ${ext} indicizzato per nome/dimensione (converti in TXT/MD/CSV per lettura testo).`
          : 'File binario indicizzato per nome/dimensione.',
      });
      continue;
    }

    if (entry.size > MAX_READABLE_FILE_BYTES && !entry.textContent) {
      binaryCount += 1;
      files.push({
        path: relPath,
        name: entry.name,
        size: entry.size,
        lastModified: modifiedIso,
        readable: false,
        status: 'too_large',
        reason: `Supera ${formatBytes(MAX_READABLE_FILE_BYTES)}: indicizzato solo per nome/dimensione.`,
      });
      continue;
    }

    const rawText = (entry.textContent || '').replace(/\u0000/g, '').trim();
    const remainingBudget = Math.max(0, MAX_TOTAL_CHARS_PER_FOLDER - totalCharsUsed);
    const maxForThisFile = Math.min(MAX_CHARS_PER_FILE, remainingBudget);

    let content: string | undefined;
    let truncated = false;
    let status: FolderFileEntry['status'] = 'read';
    let reason: string | undefined;

    if (rawText.length === 0) {
      readCount += 1;
      content = '';
    } else if (maxForThisFile <= 0) {
      binaryCount += 1;
      status = 'too_large';
      reason = 'Budget testo cartella raggiunto (indicizzato per nome).';
    } else {
      readCount += 1;
      if (rawText.length > maxForThisFile) {
        content = `${rawText.slice(0, maxForThisFile)}\n… [troncato]`;
        truncated = true;
        truncatedFileCount += 1;
      } else {
        content = rawText;
      }
      totalCharsUsed += content.length;
    }

    files.push({
      path: relPath,
      name: entry.name,
      size: entry.size,
      lastModified: modifiedIso,
      readable: status === 'read',
      status,
      content,
      truncated: truncated || undefined,
      reason,
    });
  }

  const latestTs = validEntries.reduce((max, e) => Math.max(max, e.lastModified || 0), 0);
  const dateLabel = latestTs ? ` • agg. ${formatItalianDate(latestTs)}` : '';
  const blockedNote = blockedCount > 0 ? `, ${blockedCount} bloccati HANDS_OFF` : '';
  const droppedNote = droppedCount > 0 ? ` • +${droppedCount} non elencati` : '';
  const summary = `Cartella locale: ${files.length} file (${readCount} letti, ${binaryCount} indicizzati${blockedNote})${dateLabel}${droppedNote}`;

  // Build readable index + brief preview for fallback / Live context
  const treeLines = files.slice(0, 60).map((f) => {
    const tag =
      f.status === 'read'
        ? 'LETTO'
        : f.status === 'blocked'
          ? 'BLOCCATO'
          : f.status === 'too_large'
            ? 'TROPPO GRANDE'
            : 'BINARIO';
    return `- [${tag}] ${f.path} (${formatBytes(f.size)})`;
  });
  if (files.length > 60) {
    treeLines.push(`… e altri ${files.length - 60} file.`);
  }

  const contentPreviewParts: string[] = [
    `CARTELLA: ${cleanName}`,
    `CONTENUTO (${files.length} file totali, ${readCount} con testo letto):`,
    treeLines.join('\n'),
  ];

  // Add brief content snippets for the first readable files right into the overview
  const firstReadable = files.filter((f) => f.status === 'read' && f.content && f.content.trim().length > 0).slice(0, 5);
  if (firstReadable.length > 0) {
    contentPreviewParts.push('\nESTRATTI PRINCIPALI:');
    for (const f of firstReadable) {
      contentPreviewParts.push(`--- ${f.path} ---\n${(f.content || '').slice(0, 600)}`);
    }
  }

  const node: BrainSourceNode = {
    id: options?.existingId || `src-dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    category: 'folder',
    pathOrRef: options?.pathLabel?.trim() || `${cleanName}/`,
    summary,
    content: contentPreviewParts.join('\n'),
    files,
    enabled: true,
    readOnly,
    addedAt: nowIso,
    lastSyncedAt: nowIso,
  };

  return {
    node,
    totalFound: validEntries.length,
    readCount,
    binaryCount,
    blockedCount,
    ignoredCount,
    truncatedFileCount,
  };
}

/**
 * Scores and extracts the most relevant folder trees & full file contents
 * for a user question so J.A.R.V.I.S can answer directly from attached PC folders.
 */
export function searchFoldersForPrompt(
  sources: BrainSourceNode[],
  query: string,
  maxTotalChars = 14_000
): string {
  const eligible = sources.filter(
    (s) => s.enabled && !(s.category === 'app' && (isHandsOffApp(s.name) || isHandsOffApp(s.pathOrRef)))
  );
  if (eligible.length === 0) return '';

  const cleanQuery = query.trim().toLowerCase();
  const stopWords = new Set([
    'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra',
    'che', 'chi', 'cui', 'non', 'mi', 'ti', 'si', 'ci', 'vi', 'ho', 'hai', 'ha', 'sono', 'sei', 'e', 'o', 'ma',
    'cosa', 'quali', 'quale', 'come', 'dove', 'quando', 'dammi', 'dimmi', 'leggi', 'apri', 'trova', 'cerca',
    'nella', 'nelle', 'nel', 'nei', 'dalla', 'della', 'delle', 'del', 'dei', 'all', 'al', 'ai', 'alla', 'alle',
    'cartella', 'cartelle', 'file', 'dentro', 'contenuto', 'jarvis', 'signore',
  ]);
  const terms = cleanQuery
    .replace(/[^\p{L}\p{N}_-]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));

  const folderMatches: Array<{ source: BrainSourceNode; score: number; matchedFiles: FolderFileEntry[] }> = [];

  for (const src of eligible) {
    const folderHaystack = `${src.name} ${src.pathOrRef} ${src.summary || ''}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (src.name.toLowerCase().includes(term)) score += 10;
      else if (folderHaystack.includes(term)) score += 4;
    }

    const files = Array.isArray(src.files) ? src.files : [];
    const scoredFiles: Array<{ file: FolderFileEntry; fileScore: number }> = [];
    for (const file of files) {
      let fileScore = 0;
      const lowerPath = file.path.toLowerCase();
      const lowerContent = (file.content || '').toLowerCase();
      for (const term of terms) {
        if (lowerPath.includes(term)) fileScore += 8;
        if (lowerContent.includes(term)) fileScore += 5;
      }
      if (file.status === 'read' && file.content) {
        fileScore += 0.5;
      }
      if (fileScore > 0) {
        scoredFiles.push({ file, fileScore });
      }
    }

    scoredFiles.sort((a, b) => b.fileScore - a.fileScore);
    const bestFileScore = scoredFiles[0]?.fileScore ?? 0;
    score += bestFileScore;

    // Even for broad queries ("cosa c'è nelle mie cartelle?"), include sources with real files
    if (files.length > 0 || src.content) {
      folderMatches.push({
        source: src,
        score,
        matchedFiles: scoredFiles.map((sf) => sf.file),
      });
    }
  }

  folderMatches.sort((a, b) => b.score - a.score);

  const chunks: string[] = [];
  let remaining = maxTotalChars;

  for (const item of folderMatches) {
    if (remaining <= 200) break;
    const { source, matchedFiles } = item;
    const files = Array.isArray(source.files) ? source.files : [];
    const header = `### [${source.category.toUpperCase()}] ${source.name} (${source.pathOrRef})${source.readOnly ? ' [SOLA LETTURA]' : ''}`;
    const sectionParts: string[] = [header];

    if (files.length > 0) {
      sectionParts.push(`File nella cartella (${files.length}):`);
      const treeCap = Math.min(files.length, 45);
      for (let i = 0; i < treeCap; i += 1) {
        const f = files[i];
        const statusLabel =
          f.status === 'read'
            ? 'testo letto'
            : f.status === 'blocked'
              ? 'bloccato'
              : f.status === 'too_large'
                ? 'troppo grande'
                : 'solo nome';
        sectionParts.push(`- ${f.path} (${formatBytes(f.size)}, ${statusLabel})`);
      }
      if (files.length > treeCap) {
        sectionParts.push(`… +${files.length - treeCap} altri file.`);
      }

      const filesToRead = (matchedFiles.length > 0 ? matchedFiles : files)
        .filter((f) => f.status === 'read' && f.content && f.content.trim().length > 0)
        .slice(0, 8);

      for (const file of filesToRead) {
        const currentLen = sectionParts.join('\n').length;
        const left = remaining - currentLen;
        if (left <= 180) break;
        const snippetBudget = Math.min(2800, left - 90);
        const body = (file.content || '').slice(0, snippetBudget);
        sectionParts.push(`\nContenuto file "${file.path}":\n${body}`);
      }
    } else if (source.content) {
      const snippetBudget = Math.min(2200, Math.max(200, remaining - header.length - 40));
      sectionParts.push(source.content.slice(0, snippetBudget));
    }

    const section = sectionParts.join('\n');
    const clippedSection = section.length > remaining ? `${section.slice(0, remaining - 4)}\n…` : section;
    chunks.push(clippedSection);
    remaining -= clippedSection.length + 2;
  }

  return chunks.join('\n\n').trim();
}

/**
 * Strips heavy file bodies only if total serialized brain sources would risk
 * blowing browser localStorage quota (~3.2 MB budget for sources).
 */
export function prepareSourcesForStorage(
  sources: BrainSourceNode[],
  maxBytes = 3_200_000
): BrainSourceNode[] {
  const serialized = JSON.stringify(sources);
  if (serialized.length <= maxBytes) return sources;

  // First pass: trim each file's cached content to 2000 chars
  const trimmed = sources.map((s) => {
    if (!Array.isArray(s.files)) return s;
    return {
      ...s,
      files: s.files.map((f) =>
        f.content && f.content.length > 2000
          ? { ...f, content: `${f.content.slice(0, 2000)}\n… [ridotto in memoria locale]`, truncated: true }
          : f
      ),
    };
  });
  if (JSON.stringify(trimmed).length <= maxBytes) return trimmed;

  // Second pass: keep full file tree + overview, drop raw per-file bodies beyond 400 chars
  return trimmed.map((s) => {
    if (!Array.isArray(s.files)) return s;
    return {
      ...s,
      files: s.files.map((f) =>
        f.content && f.content.length > 400
          ? { ...f, content: `${f.content.slice(0, 400)}\n…`, truncated: true }
          : f
      ),
    };
  });
}

/**
 * Reads a FileList returned by `<input type="file" webkitdirectory multiple />`
 * and groups files by their top-level folder name so multiple folders can be attached cleanly.
 */
export async function readBrowserFileListIntoFolders(
  fileList: FileList | File[],
  options?: { readOnly?: boolean }
): Promise<Array<ReturnType<typeof buildFolderNodeFromEntries>>> {
  const groups = new Map<string, RawFolderFileInput[]>();
  const files = Array.from(fileList);

  for (const file of files) {
    const rawRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const norm = normalizeRelativePath(rawRel);
    const parts = norm.split('/').filter(Boolean);
    const folderName = parts.length > 1 ? parts[0] : 'Cartella caricata';
    const relativePath = parts.length > 1 ? parts.slice(1).join('/') : file.name;

    let textContent: string | undefined;
    if (
      !isIgnoredFolderPath(norm) &&
      !isSensitiveSystemPath(relativePath) &&
      isReadableTextFile(file.name, file.type) &&
      file.size <= MAX_READABLE_FILE_BYTES
    ) {
      try {
        textContent = await file.text();
      } catch {
        textContent = undefined;
      }
    }

    const bucket = groups.get(folderName) ?? [];
    bucket.push({
      relativePath,
      name: file.name,
      size: file.size,
      lastModified: file.lastModified,
      mimeType: file.type,
      textContent,
    });
    groups.set(folderName, bucket);
  }

  return Array.from(groups.entries()).map(([folderName, entries]) =>
    buildFolderNodeFromEntries(folderName, entries, {
      readOnly: options?.readOnly,
      pathLabel: `${folderName}/`,
    })
  );
}
