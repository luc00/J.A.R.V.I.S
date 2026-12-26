# J.A.R.V.I.S — Starter / Commercial Clean Package

Pacchetto pulito pronto per l'attivazione cliente (BYO Workspace & Protected Account).
Nessun dato personale, cronologia, file di esempio, sessione o chiave API è incluso nel pacchetto.

## Requisiti

- **Node.js 20+** (consigliato Node.js 22 LTS)
- **npm** (oppure `bun`)
- Una chiave personale **Gemini API** (`GEMINI_API_KEY`) per chat, voce live, CAD 3D e ricerca web

## Attivazione rapida (5 minuti)

1. **Installa le dipendenze**
   ```bash
   npm install
   ```

2. **Configura le variabili d'ambiente (solo lato server)**
   Copia il template vuoto in `.env`:
   ```bash
   cp .env.example .env
   ```
   Su Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
   Compila almeno:
   - `GEMINI_API_KEY=` (obbligatoria per funzioni AI)
   - `APP_URL=` (consigliata in produzione, es. `https://tuo-dominio.com`)
   - `WORKSPACE_ADMIN_PASSCODE=` (opzionale, protegge il workspace lato server)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (opzionali per chiamate cellulari reali)

   > Le chiavi API **non vanno mai** prefissate con `VITE_` né inserite nel browser.

3. **Avvia in sviluppo**
   ```bash
   npm run dev
   ```
   Apri `http://localhost:3000`.

4. **Procedura guidata di primo avvio (Onboarding)**
   Al primo accesso si apre automaticamente la configurazione guidata in 3 step:
   - **Workspace & Profilo**: nome workspace, titolare, appellativo preferito, fuso orario, email e telefono urgenze opzionali.
   - **Account Protetto (Opzionale)**: impostazione di una password locale protetta (hash `scrypt` solo in memoria server) oppure uso di `WORKSPACE_ADMIN_PASSCODE` in `.env`.
   - **Provider & Ambiente**: verifica live lato server dello stato delle variabili configurate (senza esporre valori segreti).

5. **Build di produzione**
   ```bash
   npm run build
   npm run start
   ```

## Clean Reset (Azzera dati browser)

Per riportare l'app allo stato di fabbrica:
- Apri **Settings → Clean Reset → Ripristina stato pulito** (svuota `localStorage` e riapre l'onboarding).

Per un pacchetto desktop opzionale (se installato localmente su macOS/Linux/Windows), usa:
- macOS/Linux: `./scripts/sanitize-release.sh --reset-local-desktop-state`
- Windows: `.\scripts\sanitize-release.ps1 -ResetLocalDesktopState`

## Verifica anti-segreti prima di distribuire

```bash
npm run release:check
npm run release:sanitize
```

## Licenze e conformità

Consulta `LICENSE`, `THIRD_PARTY_NOTICES.md`, `SECURITY.md` e `PRIVACY.md` inclusi in questo pacchetto.
