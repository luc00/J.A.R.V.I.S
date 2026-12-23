import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFolderNodeFromEntries,
  isIgnoredFolderPath,
  isReadableTextFile,
  isSensitiveSystemPath,
  prepareSourcesForStorage,
  searchFoldersForPrompt,
} from './folderReader.ts';

test('folderReader classifies readable text vs binary files and filters ignored/sensitive paths', () => {
  assert.equal(isReadableTextFile('budget_2026.csv'), true);
  assert.equal(isReadableTextFile('note.md'), true);
  assert.equal(isReadableTextFile('fattura.pdf'), false);
  assert.equal(isReadableTextFile('foto.png'), false);

  assert.equal(isIgnoredFolderPath('node_modules/pkg/index.js'), true);
  assert.equal(isIgnoredFolderPath('docs/Thumbs.db'), true);
  assert.equal(isIgnoredFolderPath('contabilita/ottobre.csv'), false);

  assert.equal(isSensitiveSystemPath('.env.local'), true);
  assert.equal(isSensitiveSystemPath('backup/keys/id_rsa'), true);
  assert.equal(isSensitiveSystemPath('archivio/contratti.txt'), false);
});

test('buildFolderNodeFromEntries indexes tree, reads text, flags binary, and blocks sensitive files', () => {
  const result = buildFolderNodeFromEntries(
    'GESTIONE DENARO',
    [
      {
        relativePath: 'spese_ottobre.csv',
        name: 'spese_ottobre.csv',
        size: 120,
        lastModified: Date.UTC(2026, 6, 20),
        textContent: 'voce,importo\nServer,45\nStampa 3D,190',
      },
      {
        relativePath: 'ricevuta_01.pdf',
        name: 'ricevuta_01.pdf',
        size: 24500,
        lastModified: Date.UTC(2026, 6, 19),
      },
      {
        relativePath: '.env',
        name: '.env',
        size: 80,
        textContent: 'SECRET=1234',
      },
      {
        relativePath: 'node_modules/foo/bar.js',
        name: 'bar.js',
        size: 50,
        textContent: 'console.log(1)',
      },
    ],
    { readOnly: true }
  );

  assert.equal(result.node.name, 'GESTIONE DENARO');
  assert.equal(result.node.category, 'folder');
  assert.equal(result.node.readOnly, true);
  assert.equal(result.readCount, 1);
  assert.equal(result.binaryCount, 1);
  assert.equal(result.blockedCount, 1);
  assert.equal(result.ignoredCount, 1);

  const blocked = result.node.files?.find((f) => f.name === '.env');
  assert.equal(blocked?.status, 'blocked');
  assert.equal(blocked?.content, undefined);
  assert.ok(result.node.summary?.includes('1 letti'));
});

test('searchFoldersForPrompt prioritizes matching folder and returns real file text', () => {
  const money = buildFolderNodeFromEntries('GESTIONE DENARO', [
    {
      relativePath: 'entrate_2026.csv',
      name: 'entrate_2026.csv',
      size: 200,
      textContent: 'mese,fatturato\nNovembre,14500\nDicembre,18200',
    },
  ]).node;

  const hardware = buildFolderNodeFromEntries('HARDWARE ESTERNI', [
    {
      relativePath: 'inventario_dischi.txt',
      name: 'inventario_dischi.txt',
      size: 140,
      textContent: 'SSD Samsung T7 2TB - backup progetti',
    },
  ]).node;

  const moneyContext = searchFoldersForPrompt([hardware, money], 'quanto fatturato ho fatto a dicembre in gestione denaro?');
  assert.ok(moneyContext.includes('GESTIONE DENARO'));
  assert.ok(moneyContext.includes('18200'));
  assert.ok(moneyContext.indexOf('GESTIONE DENARO') < moneyContext.indexOf('HARDWARE ESTERNI'));

  const hwContext = searchFoldersForPrompt([money, hardware], 'che disco ssd ho negli hardware esterni?');
  assert.ok(hwContext.indexOf('HARDWARE ESTERNI') < hwContext.indexOf('GESTIONE DENARO'));
  assert.ok(hwContext.includes('Samsung T7'));
});

test('prepareSourcesForStorage trims oversized bodies when exceeding quota budget', () => {
  const big = buildFolderNodeFromEntries('ARCHIVIO', [
    {
      relativePath: 'log.txt',
      name: 'log.txt',
      size: 50000,
      textContent: 'A'.repeat(10000),
    },
  ]).node;

  const compacted = prepareSourcesForStorage([big], 3000);
  const fileBody = compacted[0].files?.[0].content || '';
  assert.ok(fileBody.length <= 450);
  assert.equal(compacted[0].files?.[0].truncated, true);
});
