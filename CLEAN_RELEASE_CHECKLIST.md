# Clean Release Checklist & Mappa di Sanitizzazione

Piano file-by-file per esportare **J.A.R.V.I.S Starter / Commercial Clean Package** senza modificare la logica, le route o i meccanismi interni dell'app.

## 1. Mappa file-by-file

### Da ELIMINARE dal pacchetto distribuibile
| Percorso | Motivo | Stato |
| --- | --- | --- |
| `public/assets/aistudio/` | Allegati personali, screenshot, script e vecchi documenti caricati durante lo sviluppo | Rimosso |
| `.aistudio/` | Artefatti interni e log di sessione dell'ambiente di build | Escluso da script export e `.gitignore` |
| `.playwright-cli/` | Screenshot, snapshot e cache di test browser | Escluso da script export e `.gitignore` |
| `.env`, `.env.local`, `.env.production` | File di configurazione reali con possibili chiavi | Escluso da script export e `.gitignore` |
| `node_modules/`, `dist/`, `build/`, `coverage/` | Output generati localmente | Escluso da script export |
| `Data/`, `logs/`, `tmp/`, `*.log`, `*.key`, `*.pem` | Sessioni, cache, log e chiavi locali | Escluso da script export |
| *(Solo desktop locale)* `~/.gg/auth.json`, `~/Jarvis/Data/{sessions,logs,usage.jsonl,jobs.json,mcp.json}` | Credenziali e cronologie desktop personali | Azzerabile con flag `--reset-local-desktop-state` / `-ResetLocalDesktopState` |

### Da SVUOTARE / AZZERARE (stato pulito di fabbrica)
| Percorso | Modifica applicata |
| --- | --- |
| `.env.example` | Solo placeholder vuoti (`GEMINI_API_KEY=`, `WORKSPACE_ADMIN_PASSCODE=`, `TWILIO_*=`) |
| `src/App.tsx` | Stato iniziale vuoto (`brainSources: []`, `appointments: []`, `businessTasks: []`, `callLogs: []`, `userPhoneNumber: ''`, `onboarding: DEFAULT_EMPTY_ONBOARDING`) + Clean Reset in Settings |
| `src/utils/adaState.ts` | Rimossi indirizzi IP LAN personali (`10.0.0.x`) e dispositivi preconfigurati (`printers: []`, `kasa_devices: []`) |
| `src/components/ReportWindow.tsx` & `server.ts` | Rimossi esempi di numero di telefono reale; sostituiti con placeholder neutro `+390000000000` |
| `src/features/jarvis_abilities/userProfile.test.ts` & `src/utils/phoneBridge.test.ts` | Sostituiti fixture reali con numero sintetico `+390001112222` |

### Aggiunti per Onboarding & Packaging (zero modifiche al core AI/CAD/Voice)
| Percorso | Scopo |
| --- | --- |
| `src/utils/onboardingState.ts` (+ `.test.ts`) | Logica pura validazione onboarding, template `.env` e scanner anti-segreti |
| `src/components/OnboardingWizard.tsx` | Procedura guidata di primo avvio (BYO Workspace, account opzionale, check provider lato server) |
| `server.ts` (`/api/setup/status`, `/api/setup/account`, `/api/setup/verify`) | Endpoint sicuri per stato variabili d'ambiente (solo booleani) e hash `scrypt` opzionale |
| `scripts/sanitize-release.mjs` / `.ps1` / `.sh` | Esportazione pulita in `dist-release/` + controllo anti-secret e anti-PII |
| `RELEASE_README.md`, `SECURITY.md`, `PRIVACY.md`, `THIRD_PARTY_NOTICES.md` | Documentazione commerciale pulita (pronta per `dist-release/`) |

### Da TENERE INTATTI
- `server.ts` (tutti gli endpoint `/api/chat`, `/api/chat/continue`, `/api/cad/*`, `/api/web-agent`, `/api/phone/*`, `/api/brain/sync`, `/live`)
- `src/components/NeuralBrain3D.tsx`, `AssistantDrawer.tsx`, `BrainSourcesWindow.tsx`, `CadWindow.tsx`, `AgendaWindow.tsx`, `KnowledgeWindow.tsx`, `BrowserWindow.tsx`, `KasaWindow.tsx`, `PrinterWindow.tsx`, `ReportWindow.tsx`, `AuthLock.tsx`
- `src/features/jarvis_abilities/` (`folderReader.ts`, `loopguard.ts`, `safety.ts`, `secondbrain.ts`, `userProfile.ts`, `businessLogic.ts`)
- `src/hooks/useLiveVoice.ts`, `src/utils/*`, `public/hand_landmarker.task`
- `LICENSE` (avviso di copyright MIT originale — non rimuovere)

## 2. Checklist finale pre-vendita

- [ ] Eseguire `npm run lint` e `npm run build` senza errori
- [ ] Eseguire la suite di unit test (`npx --yes tsx --test src/**/*.test.ts`)
- [ ] Eseguire `npm run release:check` (deve riportare `0 findings`)
- [ ] Eseguire `npm run release:sanitize` e verificare la creazione di `dist-release/RELEASE_MANIFEST.json`
- [ ] Sostituire i placeholder `<SECURITY_CONTACT_EMAIL>`, `<PRIVACY_CONTACT_EMAIL>`, `<EFFECTIVE_DATE>` in `SECURITY.md` e `PRIVACY.md`
- [ ] Verificare legalmente la conformità delle licenze in `THIRD_PARTY_NOTICES.md` (incluso eventuale ramo desktop AGPL-3.0)
- [ ] Testare `dist-release/` su macchina pulita: `npm install && cp .env.example .env && npm run dev`, verificare che parta la schermata `J.A.R.V.I.S SETUP`
- [ ] Verificare assenza di file `.env`, `Data/sessions`, log e asset privati prima di creare l'archivio `.zip` finale
