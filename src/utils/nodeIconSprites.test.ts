import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveNodeIconKind } from './nodeIconSprites.ts';

test('resolveNodeIconKind maps starter folders, projects, apps, and files to distinct icons', () => {
  assert.equal(
    resolveNodeIconKind({ name: 'Business Core', category: 'project', pathOrRef: 'Projects/Business_Core', readOnly: false }),
    'project'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'Note _raw', category: 'folder', pathOrRef: 'SecondBrain/_raw/notes', readOnly: true }),
    'folder_raw'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'Preventivi & Clienti', category: 'folder', pathOrRef: 'Documents/Clienti/Preventivi', readOnly: false }),
    'folder_docs'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'Foto', category: 'folder', pathOrRef: 'Documents/Foto', readOnly: false }),
    'folder'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'CAD Studio', category: 'app', pathOrRef: 'App: J.A.R.V.I.S CAD Studio', readOnly: false }),
    'app_cad'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'Piano_Settimanale.md', category: 'file', pathOrRef: 'Piano_Settimanale.md', readOnly: false }),
    'file_md'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'listino.csv', category: 'file', pathOrRef: 'listino.csv', readOnly: false }),
    'file_csv'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'contratto.pdf', category: 'file', pathOrRef: 'contratto.pdf', readOnly: false }),
    'file_pdf'
  );
  assert.equal(
    resolveNodeIconKind({ name: 'server.ts', category: 'file', pathOrRef: 'server.ts', readOnly: false }),
    'file_code'
  );
});
