#!/usr/bin/env node
/**
 * Cross-platform sanitization & release bundler for the J.A.R.V.I.S
 * Starter / Commercial Clean Package.
 *
 * Usage:
 *   node scripts/sanitize-release.mjs              # Export clean dist-release/ + scan
 *   node scripts/sanitize-release.mjs --check-only # Anti-secret & PII scan only
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist-release');
const CHECK_ONLY = process.argv.includes('--check-only');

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

const EXCLUDED_REL_PREFIXES = [
  'public/assets/aistudio',
];

const EXCLUDED_FILE_PATTERNS = [
  /^\.env($|\.(?!example$).*)/i,
  /\.log$/i,
  /\.key$/i,
  /\.pem$/i,
  /\.p12$/i,
  /\.DS_Store$/i,
  /^Thumbs\.db$/i,
];

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.txt',
  '.html', '.css', '.yml', '.yaml', '.sh', '.ps1', '.example', '.env',
]);

const SECRET_AND_PII_RULES = [
  { id: 'google-api-key', label: 'Google/Gemini API Key', regex: /AIza[0-9A-Za-z_-]{30,}/g },
  { id: 'openai-key', label: 'OpenAI API Key', regex: /\bsk-[A-Za-z0-9_-]{24,}\b/g },
  { id: 'github-token', label: 'GitHub Token', regex: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g },
  { id: 'twilio-sid', label: 'Twilio Account SID', regex: /\bAC[a-fA-F0-9]{32}\b/g },
  { id: 'private-key', label: 'Private Key Block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { id: 'personal-phone', label: 'Hardcoded personal phone reference', regex: /329[\s.-]*245[\s.-]*0020/g },
  { id: 'personal-email', label: 'Hardcoded personal email reference', regex: /lucquixada@gmail\.com/gi },
  { id: 'hardcoded-lan-ip', label: 'Personal LAN IP default', regex: /\b10\.0\.0\.(142|34|49|52|83)\b/g },
];

function normalizeRel(absPath, baseDir = ROOT) {
  return path.relative(baseDir, absPath).split(path.sep).join('/');
}

function isExcluded(absPath, isDir, baseDir = ROOT) {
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

function collectFiles(dir, baseDir = ROOT, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (isExcluded(abs, entry.isDirectory(), baseDir)) continue;
    if (entry.isDirectory()) {
      collectFiles(abs, baseDir, acc);
    } else if (entry.isFile()) {
      acc.push(abs);
    }
  }
  return acc;
}

function scanDirectory(dir) {
  const files = collectFiles(dir, dir);
  const findings = [];
  for (const abs of files) {
    const rel = normalizeRel(abs, dir);
    // Avoid self-matching this scanner script and checklist docs explaining what was removed
    if (rel === 'scripts/sanitize-release.mjs' || rel === 'CLEAN_RELEASE_CHECKLIST.md') continue;
    const ext = path.extname(abs).toLowerCase();
    const base = path.basename(abs);
    if (!TEXT_EXTENSIONS.has(ext) && base !== 'LICENSE' && base !== '.gitignore' && base !== '.env.example') {
      continue;
    }
    const content = fs.readFileSync(abs, 'utf8');
    for (const rule of SECRET_AND_PII_RULES) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(content)) {
        findings.push({ file: rel, rule: rule.id, label: rule.label });
      }
    }
  }
  return { files, findings };
}

function copyCleanRelease() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const files = collectFiles(ROOT, ROOT);
  for (const abs of files) {
    const rel = normalizeRel(abs, ROOT);
    // Use RELEASE_README.md as README.md inside the distributable package
    const destRel = rel === 'RELEASE_README.md' ? 'README.md' : rel;
    const destAbs = path.join(OUT_DIR, destRel);
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.copyFileSync(abs, destAbs);
  }

  // Ensure empty safe directories exist if buyers mount runtime folders
  fs.mkdirSync(path.join(OUT_DIR, 'Data'), { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'Data', '.gitkeep'), '');
}

if (!CHECK_ONLY) {
  copyCleanRelease();
}

const scanRoot = CHECK_ONLY ? ROOT : OUT_DIR;
const { files, findings } = scanDirectory(scanRoot);

if (!CHECK_ONLY) {
  const hash = crypto.createHash('sha256');
  for (const abs of files.sort()) {
    hash.update(normalizeRel(abs, scanRoot));
    hash.update(fs.readFileSync(abs));
  }
  const manifest = {
    package: 'J.A.R.V.I.S Starter / Commercial Clean Package',
    generatedAt: new Date().toISOString(),
    fileCount: files.length,
    bundleSha256: hash.digest('hex'),
    antiSecretFindings: findings.length,
    cleanStateVerified: findings.length === 0,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'RELEASE_MANIFEST.json'), JSON.stringify(manifest, null, 2));
}

if (findings.length > 0) {
  console.error('❌ Anti-secret / PII check FAILED:');
  for (const f of findings) {
    console.error(`   - ${f.file}: [${f.rule}] ${f.label}`);
  }
  process.exit(1);
}

console.log(
  CHECK_ONLY
    ? `✅ Anti-secret & PII check passed (${files.length} files scanned, 0 findings).`
    : `✅ Clean package exported to dist-release/ (${files.length} files, 0 secrets/PII found).`
);
