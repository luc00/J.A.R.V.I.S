import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAction,
  isHandsOffApp,
  isRawReadOnlyPath,
  isRiskyAction,
  JARVIS_TELEMETRY_ENABLED,
  redactArgs,
} from './safety.ts';
import { LoopGuard } from './loopguard.ts';
import {
  buildBrainContextSummary,
  canAuthorizeSource,
  searchAuthorizedSources,
  type BrainSourceNode,
} from './secondbrain.ts';
import {
  countAppointmentConflicts,
  formatAppointmentBriefing,
  generateExecutiveReport,
  getNextAppointment,
  hasAppointmentConflict,
  type Appointment,
} from './businessLogic.ts';

test('safety keeps telemetry off and blocks HANDS_OFF sensitive apps', () => {
  assert.equal(JARVIS_TELEMETRY_ENABLED, false);
  assert.equal(isHandsOffApp('Terminal.app'), true);
  assert.equal(isHandsOffApp('C:\\Windows\\System32\\powershell.exe'), true);
  assert.equal(isHandsOffApp('1Password'), true);
  assert.equal(isHandsOffApp('Bitwarden'), true);
  assert.equal(isHandsOffApp('regedit.exe'), true);
  assert.equal(isHandsOffApp('Notion'), false);
});

test('safety enforces _raw read-only, Italian risky verbs, and redaction', () => {
  assert.equal(isRawReadOnlyPath('SecondBrain/_raw/diary.md'), true);
  assert.equal(isRawReadOnlyPath('Projects/Active/plan.md'), false);
  assert.equal(isRiskyAction('Elimina preventivo cliente'), true);
  assert.equal(isRiskyAction('Paga fattura fornitore'), true);
  assert.equal(isRiskyAction('Apri calendario'), false);

  const writeRaw = classifyAction({
    name: 'write_file',
    target: 'Vault/_raw/notes.md',
    isWrite: true,
  });
  assert.equal(writeRaw.verdict, 'BLOCK');

  const callCheck = classifyAction({ name: 'trigger_phone_call', target: '+393331234567' });
  assert.equal(callCheck.verdict, 'ASK');

  const redacted = redactArgs('trigger_phone_call', {
    apiKey: 'secret-value',
    phoneNumber: '+39 333 123 4567',
    note: 'ok',
  });
  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(String(redacted.phoneNumber).endsWith('4567'), true);
  assert.equal(redacted.note, 'ok');
});

test('LoopGuard allows normal calls and blocks repeated identical loops', () => {
  const guard = new LoopGuard({ maxRepeats: 2, windowMs: 10_000 });
  assert.equal(guard.check('list_appointments', { day: 'today' }, 1000).allowed, true);
  assert.equal(guard.check('list_appointments', { day: 'today' }, 2000).allowed, true);
  const blocked = guard.check('list_appointments', { day: 'today' }, 3000);
  assert.equal(blocked.allowed, false);
  assert.equal(guard.check('list_appointments', { day: 'today' }, 15_000).allowed, true);
});

test('secondbrain rejects HANDS_OFF apps, locks _raw read-only, and filters context', () => {
  const denied = canAuthorizeSource({
    name: 'Keychain Access',
    category: 'app',
    pathOrRef: '/System/Applications/Utilities/Keychain Access.app',
  });
  assert.equal(denied.allowed, false);

  const rawFolder = canAuthorizeSource({
    name: 'Archivio',
    category: 'folder',
    pathOrRef: 'Dati/_raw/fatture',
    readOnly: false,
  });
  assert.equal(rawFolder.allowed, true);
  assert.equal(rawFolder.forcedReadOnly, true);
  assert.equal(rawFolder.node?.readOnly, true);

  const sources: BrainSourceNode[] = [
    rawFolder.node!,
    {
      id: 'disabled-1',
      name: 'SegretoDisattivo',
      category: 'file',
      pathOrRef: 'segreto.md',
      content: 'non leggere',
      enabled: false,
      readOnly: true,
      addedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert.equal(searchAuthorizedSources(sources, 'segreto').length, 0);
  assert.equal(buildBrainContextSummary(sources).length, 1);

  const manySources: BrainSourceNode[] = Array.from({ length: 105 }, (_, i) => ({
    id: `n-${i}`,
    name: `Nodo ${i + 1}`,
    category: i % 4 === 0 ? 'project' : i % 4 === 1 ? 'folder' : i % 4 === 2 ? 'app' : 'file',
    pathOrRef: `Ref/Nodo_${i + 1}`,
    summary: 'Contenuto di test per scala rete neurale a 100 nodi.',
    enabled: true,
    readOnly: false,
    addedAt: '2026-01-01T00:00:00.000Z',
  }));
  const ctx100 = buildBrainContextSummary(manySources);
  assert.equal(ctx100.length, 100);
});

test('businessLogic detects appointment conflicts, briefings, and builds report', () => {
  const existing: Appointment[] = [
    {
      id: 'a1',
      title: 'Riunione Clienti',
      date: '2026-12-23',
      time: '10:00',
      durationMin: 60,
      status: 'scheduled',
      createdAt: '2026-12-22T00:00:00.000Z',
    },
    {
      id: 'a2',
      title: 'Sovrapposta',
      date: '2026-12-23',
      time: '10:30',
      durationMin: 30,
      status: 'scheduled',
      createdAt: '2026-12-22T00:00:00.000Z',
    },
  ];

  const overlap = hasAppointmentConflict({ date: '2026-12-23', time: '10:45', durationMin: 30 }, existing);
  assert.equal(overlap?.id, 'a1');
  assert.equal(countAppointmentConflicts(existing), 1);

  const next = getNextAppointment(existing, Date.parse('2026-12-23T08:00:00'));
  assert.equal(next?.id, 'a1');
  assert.match(formatAppointmentBriefing(next), /Riunione Clienti/);

  const report = generateExecutiveReport({
    sources: [
      {
        id: 's1',
        name: 'Business',
        category: 'project',
        pathOrRef: 'Projects/Business',
        enabled: true,
        readOnly: false,
        addedAt: '2026-12-22T00:00:00.000Z',
      },
    ],
    tasks: [
      { id: 't1', title: 'Task A', priority: 'high', done: false, createdAt: '2026-12-22T00:00:00.000Z' },
      { id: 't2', title: 'Task B', priority: 'low', done: true, createdAt: '2026-12-22T00:00:00.000Z' },
    ],
    appointments: existing,
    calls: [
      {
        id: 'c1',
        reason: 'Scadenza urgente',
        urgency: 'urgent',
        phoneNumber: '+393330000000',
        status: 'logged',
        timestamp: '2026-12-22T09:00:00.000Z',
      },
    ],
    printersTotal: 2,
    printersPrinting: 1,
    lightsOn: 2,
    lightsTotal: 3,
    nowMs: Date.parse('2026-12-23T08:00:00'),
  });

  assert.equal(report.sources.active, 1);
  assert.equal(report.tasks.completionPercent, 50);
  assert.equal(report.tasks.highPriorityOpen, 1);
  assert.equal(report.appointments.conflictsCount, 1);
  assert.equal(report.calls.urgentCount, 1);
  assert.equal(report.hardware.printersPrinting, 1);
});
