import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildInstallerZip,
  crc32,
  createZipBuffer,
  getInstallerFilename,
  parseInstallerOS,
} from './packageBuilder.ts';

function readZipEntryNames(buf: Buffer): string[] {
  const names: string[] = [];
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    names.push(name);
    offset += 30 + nameLen + extraLen + compSize;
  }
  return names;
}

test('parseInstallerOS accepts only windows and macos', () => {
  assert.equal(parseInstallerOS('windows'), 'windows');
  assert.equal(parseInstallerOS('macos'), 'macos');
  assert.equal(parseInstallerOS('linux'), null);
  assert.equal(parseInstallerOS('../etc/passwd'), null);
  assert.equal(parseInstallerOS(''), null);
});

test('getInstallerFilename returns expected archive names', () => {
  assert.equal(getInstallerFilename('windows'), 'JARVIS-Windows.zip');
  assert.equal(getInstallerFilename('macos'), 'JARVIS-macOS.zip');
});

test('crc32 matches standard IEEE vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'ascii')), 0xcbf43926);
});

test('createZipBuffer produces valid ZIP entries and EOCD signature', () => {
  const zip = createZipBuffer([
    { name: 'hello/world.txt', data: Buffer.from('ciao jarvis', 'utf8') },
    { name: 'hello/run.sh', data: Buffer.from('#!/bin/sh\necho ok\n', 'utf8'), mode: 0o755 },
  ]);
  const names = readZipEntryNames(zip);
  assert.deepEqual(names, ['hello/world.txt', 'hello/run.sh']);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
});

test('buildInstallerZip excludes secrets/private assets and includes OS installer scripts', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-pkg-test-'));
  try {
    fs.writeFileSync(path.join(tmp, '.env'), 'SECRET_KEY=should-never-ship');
    fs.writeFileSync(path.join(tmp, '.env.example'), 'GEMINI_API_KEY=');
    fs.writeFileSync(path.join(tmp, 'RELEASE_README.md'), '# Clean README');
    fs.mkdirSync(path.join(tmp, 'public/assets/aistudio'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'public/assets/aistudio/private.png'), 'private');

    const winZip = buildInstallerZip('windows', tmp);
    const winNames = readZipEntryNames(winZip);
    assert.ok(winNames.includes('JARVIS-Windows/Installa-JARVIS.bat'));
    assert.ok(winNames.includes('JARVIS-Windows/install-windows.ps1'));
    assert.ok(winNames.includes('JARVIS-Windows/Avvia-JARVIS.bat'));
    assert.ok(winNames.includes('JARVIS-Windows/README.md'));
    assert.ok(winNames.includes('JARVIS-Windows/.env.example'));
    assert.ok(!winNames.some((n) => n.endsWith('/.env')));
    assert.ok(!winNames.some((n) => n.includes('assets/aistudio')));

    const macZip = buildInstallerZip('macos', tmp);
    const macNames = readZipEntryNames(macZip);
    assert.ok(macNames.includes('JARVIS-macOS/Installa-JARVIS.command'));
    assert.ok(macNames.includes('JARVIS-macOS/install-macos.sh'));
    assert.ok(macNames.includes('JARVIS-macOS/Avvia-JARVIS.command'));
    assert.ok(!macNames.some((n) => n.endsWith('/.env')));
    assert.ok(!macNames.some((n) => n.includes('assets/aistudio')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
