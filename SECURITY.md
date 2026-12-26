# Security Policy

Questo documento descrive le misure di sicurezza e il processo di segnalazione per la distribuzione **Starter / Commercial Clean Package** di J.A.R.V.I.S.

## Principi di sicurezza

- **Chiavi e segreti solo lato server**: `GEMINI_API_KEY`, `TWILIO_*` e `WORKSPACE_ADMIN_PASSCODE` vengono letti esclusivamente dal server Node.js (`process.env`). Non vengono mai inclusi nel bundle browser né salvati in `localStorage`.
- **Nessuna credenziale precaricata**: il pacchetto include solo `.env.example` con valori vuoti/placeholder.
- **Account protetto con hash sicuro**: l'eventuale password creata durante il primo avvio viene trasformata in hash `scrypt` con salt casuale e confrontata con `crypto.timingSafeEqual`. `WORKSPACE_ADMIN_PASSCODE` lato server ha sempre la priorità.
- **Guardrail fonti e file**: le cartelle contrassegnate `_raw` sono bloccate in sola lettura; i file sensibili (`.env`, `.key`, `.pem`, gestori password) sono bloccati dai guardrail `HANDS_OFF`.
- **Validazione telefonica e rate limiting**: l'endpoint telefonico valida il formato E.164, esegue escape XML su TwiML e applica un limite di frequenza.

## Ambiente supportato

Solo l'ultima versione rilasciata dal distributore riceve aggiornamenti di sicurezza.

## Come segnalare una vulnerabilità

Non aprire segnalazioni pubbliche contenenti dettagli sfruttabili o chiavi.
Contatta privatamente il team di supporto del distributore (`<SECURITY_CONTACT_EMAIL>`) indicando:

1. Impatto e prerequisiti (es. accesso locale, input utente, richiesta rete)
2. Passi minimi per riprodurre il problema
3. Versione Node.js / sistema operativo / configurazione deploy

## Fuori ambito

- Azioni esplicitamente approvate dall'utente autenticato attraverso le conferme degli strumenti
- Compromissione già avvenuta dell'account o del dispositivo dell'utente finale
