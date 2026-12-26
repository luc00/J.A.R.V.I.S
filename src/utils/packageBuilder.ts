import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export type InstallerOS = 'windows' | 'macos';

export interface ZipEntry {
  name: string;
  data: Buffer;
  mode?: number;
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  '.aistudio',
  '.playwright-cli',
  'dist',
  'dist-release',
  'starter-kit',
  'coverage',
  'Data',
  'logs',
  'tmp',
  'build',
]);

const EXCLUDED_REL_PREFIXES = ['public/assets/aistudio'];

const EXCLUDED_FILE_PATTERNS = [
  /^\.env($|\.(?!example$).*)/i,
  /\.log$/i,
  /\.key$/i,
  /\.pem$/i,
  /\.p12$/i,
  /\.DS_Store$/i,
  /^Thumbs\.db$/i,
];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function parseInstallerOS(raw: string): InstallerOS | null {
  if (raw === 'windows' || raw === 'macos') return raw;
  return null;
}

export function getInstallerFilename(os: InstallerOS): string {
  return os === 'windows' ? 'JARVIS-Windows.zip' : 'JARVIS-macOS.zip';
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { dosTime, dosDate };
}

/**
 * Creates a standards-compliant ZIP archive using Node's built-in zlib
 * while preserving POSIX file permissions (e.g. 0o755 for macOS .command/.sh scripts).
 */
export function createZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;
  const { dosTime, dosDate } = getDosDateTime(new Date());

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const rawData = entry.data;
    const checksum = crc32(rawData);
    const compressed = zlib.deflateRawSync(rawData, { level: 6 });

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate compression
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localChunks.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const mode = entry.mode ?? 0o644;
    const externalAttrs = ((0o100000 | mode) << 16) >>> 0;
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(0x031e, 4); // version made by (Unix, 3.0)
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(externalAttrs, 38); // POSIX mode
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function normalizeRel(absPath: string, baseDir: string): string {
  return path.relative(baseDir, absPath).split(path.sep).join('/');
}

function isExcluded(absPath: string, isDir: boolean, baseDir: string): boolean {
  const rel = normalizeRel(absPath, baseDir);
  if (!rel || rel === '.') return false;
  const base = path.basename(absPath);
  if (isDir && EXCLUDED_DIRS.has(base)) return true;
  if (EXCLUDED_REL_PREFIXES.some((prefix) => rel === prefix || rel.startsWith(`${prefix}/`))) {
    return true;
  }
  if (!isDir && EXCLUDED_FILE_PATTERNS.some((re) => re.test(base))) return true;
  return false;
}

function collectCleanFiles(dir: string, baseDir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (isExcluded(abs, entry.isDirectory(), baseDir)) continue;
    if (entry.isDirectory()) {
      collectCleanFiles(abs, baseDir, acc);
    } else if (entry.isFile()) {
      acc.push(abs);
    }
  }
  return acc;
}

function buildOsInstallerEntries(os: InstallerOS, rootFolder: string): ZipEntry[] {
  if (os === 'windows') {
    const installBat = [
      '@echo off',
      'chcp 65001 >nul',
      'title J.A.R.V.I.S - Installazione Windows',
      'cd /d "%~dp0"',
      'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-windows.ps1"',
      'if errorlevel 1 (',
      '  echo.',
      '  echo Installazione interrotta. Controlla il messaggio qui sopra.',
      '  pause',
      ')',
      '',
    ].join('\r\n');

    const installPs1 = [
      '$ErrorActionPreference = "Stop"',
      'Set-Location -Path $PSScriptRoot',
      'Write-Host "=== J.A.R.V.I.S - Installazione Windows ===" -ForegroundColor Cyan',
      '',
      'if (-not (Get-Command node -ErrorAction SilentlyContinue)) {',
      '  Write-Host "Node.js non trovato. Installa Node.js 20+ (LTS) da https://nodejs.org e riapri Installa-JARVIS.bat." -ForegroundColor Red',
      '  Start-Process "https://nodejs.org/it/download"',
      '  exit 1',
      '}',
      '',
      '$nodeVersion = (node -v).TrimStart("v")',
      '$major = [int]($nodeVersion.Split(".")[0])',
      'if ($major -lt 20) {',
      '  Write-Host "Versione Node.js rilevata: $nodeVersion. È richiesto Node.js 20 o superiore." -ForegroundColor Red',
      '  exit 1',
      '}',
      'Write-Host "Node.js $nodeVersion rilevato." -ForegroundColor Green',
      '',
      'if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {',
      '  Copy-Item ".env.example" ".env"',
      '  Write-Host "Creato file .env da .env.example (inserisci la tua GEMINI_API_KEY in .env)." -ForegroundColor Yellow',
      '}',
      '',
      'if (-not (Test-Path "Data")) {',
      '  New-Item -ItemType Directory -Path "Data" | Out-Null',
      '}',
      '',
      'Write-Host "Installazione delle dipendenze (npm install)..." -ForegroundColor Cyan',
      'npm install',
      '',
      'Write-Host ""',
      'Write-Host "Installazione completata!" -ForegroundColor Green',
      'Write-Host "Avvio di J.A.R.V.I.S su http://localhost:3000 ..." -ForegroundColor Cyan',
      'Write-Host "Le prossime volte puoi usare Avvia-JARVIS.bat." -ForegroundColor Gray',
      'Start-Process "http://localhost:3000"',
      'npm run dev',
      '',
    ].join('\r\n');

    const startBat = [
      '@echo off',
      'chcp 65001 >nul',
      'title J.A.R.V.I.S',
      'cd /d "%~dp0"',
      'start "" "http://localhost:3000"',
      'npm run dev',
      '',
    ].join('\r\n');

    const guide = [
      'J.A.R.V.I.S — Guida rapida di installazione (Windows 10/11)',
      '============================================================',
      '',
      '1. Estrai l’intera cartella JARVIS-Windows sul desktop o in Documenti.',
      '2. Fai doppio clic su "Installa-JARVIS.bat".',
      '   - Verifica Node.js 20+ (se manca apre nodejs.org).',
      '   - Crea .env da .env.example.',
      '   - Esegue "npm install".',
      '   - Avvia J.A.R.V.I.S e apre http://localhost:3000 nel browser.',
      '3. Apri ".env" con Blocco Note e inserisci la tua GEMINI_API_KEY (opzionalmente WORKSPACE_ADMIN_PASSCODE).',
      '4. Le volte successive avvia direttamente "Avvia-JARVIS.bat".',
      '',
    ].join('\r\n');

    return [
      { name: `${rootFolder}/Installa-JARVIS.bat`, data: Buffer.from(installBat, 'utf8'), mode: 0o644 },
      { name: `${rootFolder}/install-windows.ps1`, data: Buffer.from(installPs1, 'utf8'), mode: 0o644 },
      { name: `${rootFolder}/Avvia-JARVIS.bat`, data: Buffer.from(startBat, 'utf8'), mode: 0o644 },
      { name: `${rootFolder}/INSTALLAZIONE.txt`, data: Buffer.from(guide, 'utf8'), mode: 0o644 },
    ];
  }

  const installSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'cd "$(dirname "$0")"',
    '',
    'echo "=== J.A.R.V.I.S — Installazione macOS ==="',
    '',
    'if ! command -v node >/dev/null 2>&1; then',
    '  echo "Node.js non trovato. Installa Node.js 20+ (LTS) da https://nodejs.org e riprova."',
    '  open "https://nodejs.org/it/download" || true',
    '  exit 1',
    'fi',
    '',
    'NODE_MAJOR="$(node -p "process.versions.node.split(\'.\')[0]")"',
    'if [ "$NODE_MAJOR" -lt 20 ]; then',
    '  echo "Versione Node.js rilevata: $(node -v). È richiesto Node.js 20 o superiore."',
    '  exit 1',
    'fi',
    'echo "Node.js $(node -v) rilevato."',
    '',
    'if [ ! -f ".env" ] && [ -f ".env.example" ]; then',
    '  cp ".env.example" ".env"',
    '  echo "Creato file .env da .env.example (inserisci la tua GEMINI_API_KEY in .env)."',
    'fi',
    '',
    'mkdir -p Data',
    'chmod +x Installa-JARVIS.command Avvia-JARVIS.command install-macos.sh 2>/dev/null || true',
    '',
    'echo "Installazione delle dipendenze (npm install)..."',
    'npm install',
    '',
    'echo ""',
    'echo "Installazione completata! Avvio di J.A.R.V.I.S su http://localhost:3000 ..."',
    'echo "Le prossime volte puoi fare doppio clic su Avvia-JARVIS.command."',
    '(sleep 2 && open "http://localhost:3000") &',
    'npm run dev',
    '',
  ].join('\n');

  const startCommand = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'cd "$(dirname "$0")"',
    '(sleep 2 && open "http://localhost:3000") &',
    'npm run dev',
    '',
  ].join('\n');

  const guide = [
    'J.A.R.V.I.S — Guida rapida di installazione (macOS)',
    '===================================================',
    '',
    '1. Estrai l’intera cartella JARVIS-macOS in Applicazioni o nella tua Home.',
    '2. Fai doppio clic su "Installa-JARVIS.command" (al primo avvio su macOS: clic destro → Apri).',
    '   - Oppure da Terminale: bash install-macos.sh',
    '   - Verifica Node.js 20+, crea .env da .env.example, esegue "npm install" e avvia il server.',
    '3. Apri ".env" e inserisci la tua GEMINI_API_KEY (opzionalmente WORKSPACE_ADMIN_PASSCODE).',
    '4. Le volte successive avvia direttamente "Avvia-JARVIS.command".',
    '',
  ].join('\n');

  return [
    { name: `${rootFolder}/Installa-JARVIS.command`, data: Buffer.from(installSh, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/install-macos.sh`, data: Buffer.from(installSh, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/Avvia-JARVIS.command`, data: Buffer.from(startCommand, 'utf8'), mode: 0o755 },
    { name: `${rootFolder}/INSTALLAZIONE.txt`, data: Buffer.from(guide, 'utf8'), mode: 0o644 },
  ];
}

export function buildInstallerZip(os: InstallerOS, projectRoot: string): Buffer {
  const rootFolder = os === 'windows' ? 'JARVIS-Windows' : 'JARVIS-macOS';
  const files = collectCleanFiles(projectRoot, projectRoot);
  const entries: ZipEntry[] = [];

  for (const abs of files) {
    const rel = normalizeRel(abs, projectRoot);
    const destRel = rel === 'RELEASE_README.md' ? 'README.md' : rel;
    const isScript = destRel.endsWith('.sh') || destRel.endsWith('.command');
    entries.push({
      name: `${rootFolder}/${destRel}`,
      data: fs.readFileSync(abs),
      mode: isScript ? 0o755 : 0o644,
    });
  }

  entries.push({ name: `${rootFolder}/Data/.gitkeep`, data: Buffer.alloc(0), mode: 0o644 });
  entries.push(...buildOsInstallerEntries(os, rootFolder));

  return createZipBuffer(entries);
}
