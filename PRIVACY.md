# Privacy Notice

Data effettiva: configurabile dal distributore (`<EFFECTIVE_DATE>`).

Questa informativa spiega in modo chiaro quali dati vengono gestiti dal pacchetto **J.A.R.V.I.S Starter / Commercial Clean Package** quando installato e gestito dal cliente finale (**BYO Workspace**).

## Sintesi

- Il pacchetto non include telemetria, analytics o tracciamento nascosto verso lo sviluppatore originario.
- Non contiene dati personali, cronologie, account o file precaricati.
- I dati escono dall'ambiente del cliente **solo** verso i servizi esterni configurati esplicitamente dal cliente stesso.

## Dati locali nel browser

Quando l'utente utilizza l'interfaccia web, nel `localStorage` del browser vengono salvati esclusivamente i dati del proprio workspace:
- preferenze interfaccia e dispositivi audio/video selezionati
- stato completamento onboarding e profilo aziendale inserito dall'utente (mai password, mai API key, mai token di sessione)
- agenda, attività, cronologia messaggi e metadati delle fonti/cartelle collegate manualmente

L'utente può cancellare tutto in qualsiasi momento tramite **Settings → Clean Reset → Ripristina stato pulito**.

## Servizi esterni configurabili dal cliente

- **Google Gemini API (`GEMINI_API_KEY`)**: riceve i prompt, la cronologia conversazionale recente e il contesto delle fonti autorizzate necessarie a rispondere, generare modelli CAD o svolgere ricerche web.
- **Twilio (`TWILIO_*`, opzionale)**: se attivato dal cliente, riceve il numero destinatario E.164 e il testo dell'alert vocale per effettuare chiamate in uscita.
- **Dispositivi locali opzionali (Kasa / stampanti 3D Moonraker)**: nessun indirizzo IP è preconfigurato; vengono contattati solo se aggiunti dall'utente.

Le informative privacy di ciascun fornitore esterno si applicano ai dati inviati verso i rispettivi servizi.

## Contatti

Per domande sulla privacy o gestione dati della propria installazione, rivolgersi al titolare del workspace o al supporto indicato dal distributore (`<PRIVACY_CONTACT_EMAIL>`).
