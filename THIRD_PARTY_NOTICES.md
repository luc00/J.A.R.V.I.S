# Third-Party Notices & License Compliance

Prima della rivendita commerciale o ridistribuzione pubblica, verificare sempre i termini delle licenze elencate di seguito con un consulente legale.

## Licenza della base web corrente

Il file `LICENSE` nella root del repository riporta la licenza **MIT** della base web originale (mantenere intatto l'avviso di copyright previsto dalla licenza MIT).

## Componenti open-source principali (`package.json`)

| Componente | Uso | Licenza tipica |
| --- | --- | --- |
| `react`, `react-dom` | UI SPA | MIT |
| `vite`, `@vitejs/plugin-react` | Build & Dev server | MIT |
| `express`, `ws`, `dotenv` | Backend HTTP/WebSocket & config `.env` | MIT |
| `@google/genai` | SDK ufficiale API AI server-side | Apache-2.0 |
| `@mediapipe/tasks-vision` + `/public/hand_landmarker.task` | Riconoscimento gesture locale | Apache-2.0 |
| `three` | Motore 3D WebGL | MIT |
| `framer-motion` | Animazioni UI | MIT |
| `lucide-react` | Icone | ISC |
| `tailwindcss` | Styling utility CSS | MIT |
| `typescript`, `tsx`, `esbuild` | Tooling di compilazione e runtime TS | Apache-2.0 / MIT |

## Nota su eventuali componenti desktop di riferimento

Se in futuro si distribuisce anche la variante desktop basata su **Roamies / Jarvis** (Tauri + sidecar agent), tenere presente che i componenti upstream possono includere licenze **AGPL-3.0** (`@kenkaiiii/gg-agent`) e SDK proprietari (es. Anthropic Agent SDK), oltre a modelli vocali sotto **CC BY 4.0** (NVIDIA Parakeet). In tal caso mantenere obbligatoriamente tutti gli avvisi originali, i testi di licenza e il rispetto delle condizioni AGPL-3.0/proprietarie.

## Verifica dipendenze complete

```bash
npm ls --all
```
