import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeKnowledgeGaps,
  buildProfilePromptContext,
  DEFAULT_USER_PROFILE,
  normalizeUserProfile,
  stripRoboticHonorifics,
} from './userProfile';
import { DEFAULT_STARTER_SOURCES } from './secondbrain';

test('stripRoboticHonorifics removes leading and trailing Signore/Sir clichés without breaking normal Italian', () => {
  assert.equal(stripRoboticHonorifics('Signore, ecco il riepilogo.'), 'Ecco il riepilogo.');
  assert.equal(stripRoboticHonorifics('Certamente, signore. Prenoto subito.'), 'Certamente. Prenoto subito.');
  assert.equal(stripRoboticHonorifics('Tutto pronto, signore.'), 'Tutto pronto.');
  assert.equal(stripRoboticHonorifics('Done, Sir.'), 'Done.');
  // Legitimate noun usage must stay intact
  assert.equal(
    stripRoboticHonorifics('Ha chiamato il signore Rossi per il preventivo.'),
    'Ha chiamato il signore Rossi per il preventivo.'
  );
  assert.equal(stripRoboticHonorifics('Perfetto, ho salvato la nota.'), 'Perfetto, ho salvato la nota.');
});

test('normalizeUserProfile trims strings and defaults invalid communication styles', () => {
  const normalized = normalizeUserProfile({
    preferredName: '  Luca  ',
    communicationStyle: 'invalid_style',
    companyName: '  Officina Nova ',
  });
  assert.equal(normalized.preferredName, 'Luca');
  assert.equal(normalized.companyName, 'Officina Nova');
  assert.equal(normalized.communicationStyle, 'amichevole');
  assert.equal(normalized.defaultMeetingMinutes, '30');
});

test('analyzeKnowledgeGaps flags missing critical info and updates completeness as fields are filled', () => {
  const emptyReport = analyzeKnowledgeGaps({
    profile: { ...DEFAULT_USER_PROFILE, preferredName: '' },
    facts: [],
    sources: DEFAULT_STARTER_SOURCES,
    phoneNumber: '',
  });
  assert.ok(emptyReport.completenessPercent < 20);
  assert.ok(emptyReport.criticalMissingCount >= 4);
  assert.equal(emptyReport.missingItems[0].priority, 'critical');
  assert.ok(emptyReport.nextQuestion && emptyReport.nextQuestion.length > 10);

  const enrichedProfile = {
    ...DEFAULT_USER_PROFILE,
    preferredName: 'Luca',
    companyName: 'Studio Nova',
    offerings: 'Prototipi e consulenza',
    goals: 'Acquisire 5 nuovi clienti',
    workingHours: '09:00-18:00',
    urgentCallCriteria: 'Clienti VIP o scadenze critiche',
  };
  const enrichedReport = analyzeKnowledgeGaps({
    profile: enrichedProfile,
    facts: [
      {
        id: 'f1',
        category: 'business',
        title: 'Listino base',
        content: 'Consulenza 90 euro/ora',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    sources: [
      {
        id: 'real-1',
        name: 'Clienti 2026',
        category: 'folder',
        pathOrRef: 'Documents/Clienti_2026',
        summary: 'Cartella reale contratti',
        enabled: true,
        readOnly: true,
        addedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    phoneNumber: '+390001112222',
  });

  assert.ok(enrichedReport.completenessPercent > emptyReport.completenessPercent);
  assert.equal(enrichedReport.criticalMissingCount, 0);
  assert.equal(
    enrichedReport.missingItems.some((m) => m.fieldKey === 'preferredName'),
    false
  );
  assert.equal(
    enrichedReport.missingItems.some((m) => m.id === 'gap-real-sources'),
    false
  );
});

test('buildProfilePromptContext includes user facts and top missing gaps', () => {
  const profile = { ...DEFAULT_USER_PROFILE, preferredName: 'Elena', companyName: 'Atelier Nord' };
  const facts = [
    {
      id: 'f1',
      category: 'preferenze' as const,
      title: 'Tono email',
      content: 'Breve e diretto senza convenevoli',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const report = analyzeKnowledgeGaps({
    profile,
    facts,
    sources: [],
    phoneNumber: '+390001112222',
  });
  const ctx = buildProfilePromptContext(profile, facts, report);
  assert.ok(ctx.includes('Elena'));
  assert.ok(ctx.includes('Atelier Nord'));
  assert.ok(ctx.includes('Breve e diretto senza convenevoli'));
  assert.ok(ctx.includes('Informazioni mancanti principali'));
});
