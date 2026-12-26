import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  Globe,
  Loader2,
  Lock,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BASE_PRICE_USD,
  convertUsdPrice,
  formatCurrencyPrice,
  getDefaultCurrencyRates,
  sanitizeRatesMap,
  SUPPORTED_CURRENCIES,
  type CurrencyRates,
  type SupportedCurrency,
} from '../utils/currency';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type SelectedOS = 'windows' | 'macos';

interface LandingPageProps {
  onAccess: () => void;
  onSelectOS: (os: SelectedOS) => void;
}

const SHOWCASE_PANELS = [
  {
    id: 'rete-neurale',
    title: 'RETE NEURALE 3D',
    subtitle:
      'Collega memoria, progetti, cartelle locali e contesto aziendale in un’unica mappa interattiva tridimensionale.',
    cta: 'Esplora i pacchetti',
  },
  {
    id: 'agenti-tool',
    title: 'AGENTI & TOOL',
    subtitle:
      'Automazione locale assistita, voce naturale, agenda, modelli CAD 3D, ricerca web e controlli di sicurezza sulle azioni.',
    cta: 'Scopri come funziona',
  },
  {
    id: 'privacy-locale',
    title: 'PRIVACY LOCALE',
    subtitle:
      'Ambiente pulito senza dati precaricati, account protetto lato server e pieno controllo su file, chiavi e permessi.',
    cta: 'Verifica i requisiti',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Scegli il pacchetto e autorizza',
    description:
      'Seleziona Windows o macOS e conferma il permesso di installazione richiesto dal browser sul tuo computer: nessun terminale.',
  },
  {
    number: '02',
    title: 'Trova l’icona sul tuo PC',
    description:
      'L’icona J.A.R.V.I.S compare subito su Desktop, menu Start o Dock come una vera app dedicata.',
  },
  {
    number: '03',
    title: 'Apri l’app ed entra subito',
    description:
      'Appena clicchi sull’icona entri direttamente nella zona di accesso e configurazione del tuo workspace privato.',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'Devo usare il terminale o scrivere comandi per installare?',
    a: 'No. L’installazione avviene tramite il permesso di sistema richiesto direttamente dal browser sul tuo PC o Mac: confermi e l’icona J.A.R.V.I.S viene aggiunta sul computer.',
  },
  {
    q: 'Cosa vedo appena apro l’icona installata?',
    a: 'L’app si apre in finestra dedicata direttamente nella zona di accesso e configurazione del tuo workspace, saltando la pagina di presentazione.',
  },
  {
    q: 'Dove vengono salvate le chiavi API e le password?',
    a: 'Le chiavi API (Gemini e Twilio opzionale) vivono esclusivamente lato server nel file .env o nei Secrets del provider. Non vengono mai inserite nel browser né salvate in localStorage.',
  },
  {
    q: 'Posso azzerare tutto e ricominciare da capo?',
    a: 'Sì. Da Settings → Clean Reset puoi svuotare tutti i dati del browser in qualsiasi momento e riaprire la schermata iniziale di accesso.',
  },
] as const;

function WindowsMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2 3.5L10.8 2.3V11.2H2V3.5ZM12 2.1L22 0.8V11.2H12V2.1ZM2 12.4H10.8V21.3L2 20.1V12.4ZM12 12.4H22V22.8L12 21.5V12.4Z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.36 12.7c-.02-2.25 1.84-3.34 1.92-3.4-1.05-1.53-2.68-1.74-3.25-1.76-1.37-.14-2.7.82-3.4.82-.71 0-1.79-.8-2.95-.78-1.5.02-2.89.89-3.66 2.25-1.58 2.74-.4 6.79 1.11 8.99.75 1.09 1.63 2.31 2.8 2.27 1.13-.05 1.56-.72 2.92-.72 1.36 0 1.75.72 2.93.7 1.22-.02 1.98-1.1 2.72-2.19.86-1.26 1.21-2.49 1.23-2.55-.03-.01-2.35-.91-2.37-3.43ZM14.12 6.08c.61-.75 1.03-1.78.92-2.82-.89.04-1.98.6-2.61 1.34-.56.66-1.06 1.72-.93 2.73 1 .08 2.01-.5 2.62-1.25Z" />
    </svg>
  );
}

function CurrencySelector({
  currency,
  onChange,
  id,
}: {
  currency: SupportedCurrency;
  onChange: (next: SupportedCurrency) => void;
  id: string;
}) {
  return (
    <label
      htmlFor={id}
      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-300 bg-white hover:border-black transition-colors text-xs sm:text-sm font-medium text-black cursor-pointer shrink-0"
    >
      <Globe size={15} className="text-neutral-600 shrink-0" />
      <span className="sr-only">Valuta</span>
      <select
        id={id}
        data-testid={`currency-select-${id}`}
        value={currency}
        onChange={(e) => onChange(e.target.value as SupportedCurrency)}
        className="bg-transparent text-black font-semibold focus:outline-none cursor-pointer pr-1"
      >
        {SUPPORTED_CURRENCIES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.code} ({item.symbol})
          </option>
        ))}
      </select>
    </label>
  );
}

interface PackageCardsProps {
  currency: SupportedCurrency;
  rates: CurrencyRates;
  ratesSource: 'live' | 'fallback';
  onCurrencyChange: (next: SupportedCurrency) => void;
  selectorId: string;
  isInstallable: boolean;
  isInstalled: boolean;
  installingOS: SelectedOS | null;
  selectedInstallOS: SelectedOS | null;
  installStatus: 'idle' | 'accepted' | 'dismissed' | 'guide';
  downloadingOS: SelectedOS | null;
  downloadError: string | null;
  onInstallOS: (os: SelectedOS) => void;
  onDownloadOfflineZip: (os: SelectedOS) => void;
  onAccess: (os?: SelectedOS) => void;
}

function PackageCards({
  currency,
  rates,
  ratesSource,
  onCurrencyChange,
  selectorId,
  isInstallable,
  isInstalled,
  installingOS,
  selectedInstallOS,
  installStatus,
  downloadingOS,
  downloadError,
  onInstallOS,
  onDownloadOfflineZip,
  onAccess,
}: PackageCardsProps) {
  const isWinLoading = installingOS === 'windows';
  const isMacLoading = installingOS === 'macos';
  const convertedAmount = convertUsdPrice(BASE_PRICE_USD, currency, rates);
  const formattedPrice = formatCurrencyPrice(convertedAmount, currency);
  const baseUsdLabel = formatCurrencyPrice(BASE_PRICE_USD, 'USD');

  return (
    <div className="space-y-4">
      {/* Compact Pricing & Currency Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span
            data-testid={`active-price-${selectorId}`}
            className="text-xl font-extrabold text-black tracking-tight tabular-nums"
          >
            {formattedPrice}
          </span>
          <span className="text-xs text-neutral-600">
            {currency === 'USD'
              ? 'Licenza singola · Acquisto unico'
              : `≈ ${baseUsdLabel} USD · Cambio ${ratesSource === 'live' ? 'in tempo reale' : 'indicativo'}`}
          </span>
        </div>
        <CurrencySelector
          id={selectorId}
          currency={currency}
          onChange={onCurrencyChange}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Windows Card */}
        <article className="flex flex-col justify-between bg-neutral-50 border border-neutral-200 hover:border-black rounded-xl p-6 sm:p-7 transition-colors">
          <div>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div className="w-12 h-12 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-black">
                <WindowsMark />
              </div>
              <span className="text-xs text-neutral-500 whitespace-nowrap shrink-0 tabular-nums">
                Windows 10/11 · 64-bit
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-black tracking-tight mb-1.5">
              J.A.R.V.I.S per Windows
            </h3>
            <p className="text-sm font-semibold text-black tabular-nums mb-3">
              {formattedPrice}
              {currency !== 'USD' && (
                <span className="ml-2 text-xs font-normal text-neutral-500">
                  ({baseUsdLabel} USD)
                </span>
              )}
            </p>
            <p className="text-sm text-neutral-600 leading-relaxed mb-6">
              Conferma il permesso richiesto dal PC per installare l’icona di <span className="font-semibold text-black">J.A.R.V.I.S</span> sul Desktop e nel menu Start. Zero terminale.
            </p>
          </div>

          <button
            type="button"
            disabled={installingOS !== null}
            onClick={() => onInstallOS('windows')}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-black hover:bg-neutral-800 disabled:bg-neutral-400 text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer disabled:cursor-wait whitespace-nowrap"
          >
            {isWinLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Richiesta permesso...
              </>
            ) : isInstalled && selectedInstallOS === 'windows' ? (
              <>
                <Check size={16} />
                Installato su Windows
              </>
            ) : (
              <>
                <Download size={16} />
                Installa per Windows
              </>
            )}
          </button>
        </article>

        {/* macOS Card */}
        <article className="flex flex-col justify-between bg-neutral-50 border border-neutral-200 hover:border-black rounded-xl p-6 sm:p-7 transition-colors">
          <div>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div className="w-12 h-12 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-black">
                <AppleMark />
              </div>
              <span className="text-xs text-neutral-500 whitespace-nowrap shrink-0">
                Apple Silicon &amp; Intel
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-black tracking-tight mb-1.5">
              J.A.R.V.I.S per macOS
            </h3>
            <p className="text-sm font-semibold text-black tabular-nums mb-3">
              {formattedPrice}
              {currency !== 'USD' && (
                <span className="ml-2 text-xs font-normal text-neutral-500">
                  ({baseUsdLabel} USD)
                </span>
              )}
            </p>
            <p className="text-sm text-neutral-600 leading-relaxed mb-6">
              Conferma il permesso richiesto dal Mac per installare l’icona di <span className="font-semibold text-black">J.A.R.V.I.S</span> nel Dock e in Applicazioni. Zero terminale.
            </p>
          </div>

          <button
            type="button"
            disabled={installingOS !== null}
            onClick={() => onInstallOS('macos')}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-black hover:bg-neutral-800 disabled:bg-neutral-400 text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer disabled:cursor-wait whitespace-nowrap"
          >
            {isMacLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Richiesta permesso...
              </>
            ) : isInstalled && selectedInstallOS === 'macos' ? (
              <>
                <Check size={16} />
                Installato su macOS
              </>
            ) : (
              <>
                <Download size={16} />
                Installa per macOS
              </>
            )}
          </button>
        </article>
      </div>

      {/* Install Status / Native Permission Guide */}
      {(installStatus === 'accepted' || isInstalled) && (
        <div
          role="status"
          data-testid={`install-success-${selectorId}`}
          className="rounded-xl border border-black bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <img
              src="/pwa-192x192.png"
              alt="Icona J.A.R.V.I.S"
              className="w-11 h-11 rounded-xl shrink-0"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-black">
                J.A.R.V.I.S è installato sul tuo computer
              </p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Trovi l’icona sul Desktop / menu Start / Dock: appena la apri entri direttamente nella zona di accesso.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAccess(selectedInstallOS ?? undefined)}
            className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Accedi ora
            <ArrowRight size={14} />
          </button>
        </div>
      )}

      {installStatus === 'guide' && selectedInstallOS && !isInstalled && (
        <div
          role="status"
          data-testid={`install-guide-${selectorId}`}
          className="rounded-xl border border-neutral-300 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <img
              src="/pwa-192x192.png"
              alt="Icona J.A.R.V.I.S"
              className="w-11 h-11 rounded-xl shrink-0 mt-0.5"
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-black">
                {isInstallable
                  ? 'Conferma il permesso richiesto dal browser per installare l’icona.'
                  : selectedInstallOS === 'windows'
                  ? 'Aggiungi l’icona J.A.R.V.I.S su Windows'
                  : 'Aggiungi l’icona J.A.R.V.I.S su macOS'}
              </p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {selectedInstallOS === 'windows'
                  ? 'Su Chrome o Edge clicca l’icona "Installa app" nella barra degli indirizzi in alto a destra e conferma il permesso: l’icona apparirà sul Desktop e nel menu Start.'
                  : 'Su Safari clicca File → "Aggiungi al Dock". Su Chrome clicca l’icona "Installa app" nella barra degli indirizzi e conferma: l’icona apparirà nel Dock.'}
              </p>
              <button
                type="button"
                disabled={downloadingOS !== null}
                onClick={() => onDownloadOfflineZip(selectedInstallOS)}
                className="pt-1 text-xs font-medium text-neutral-500 hover:text-black underline underline-offset-2 cursor-pointer"
              >
                {downloadingOS === selectedInstallOS
                  ? 'Preparazione pacchetto...'
                  : `Oppure scarica l’archivio offline (${selectedInstallOS === 'windows' ? 'JARVIS-Windows.zip' : 'JARVIS-macOS.zip'})`}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAccess(selectedInstallOS)}
            className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Accedi
            <ArrowRight size={14} />
          </button>
        </div>
      )}

      {installStatus === 'dismissed' && (
        <div
          role="status"
          className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-700"
        >
          Installazione annullata. Puoi cliccare di nuovo sul pacchetto quando vuoi per concedere il permesso al PC.
        </div>
      )}

      {downloadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {downloadError}
        </div>
      )}

      {/* Access Zone lives strictly inside the Packages area */}
      {installStatus !== 'guide' && installStatus !== 'accepted' && !isInstalled && (
        <div className="pt-3 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt=""
              aria-hidden="true"
              className="w-6 h-6 rounded-md shrink-0"
            />
            <span className="text-xs text-neutral-600">
              Hai già l’icona J.A.R.V.I.S installata sul tuo PC?
            </span>
          </div>
          <button
            type="button"
            data-testid={`packages-access-${selectorId}`}
            onClick={() => onAccess(selectedInstallOS ?? undefined)}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-neutral-300 hover:border-black bg-white text-xs sm:text-sm font-semibold text-black transition-colors whitespace-nowrap cursor-pointer"
          >
            Accedi
            <ArrowRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function LandingPage({ onAccess, onSelectOS }: LandingPageProps) {
  const { isInstallable, isInstalled, triggerInstallPrompt } = usePWAInstall();
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [installingOS, setInstallingOS] = useState<SelectedOS | null>(null);
  const [selectedInstallOS, setSelectedInstallOS] = useState<SelectedOS | null>(null);
  const [installStatus, setInstallStatus] = useState<'idle' | 'accepted' | 'dismissed' | 'guide'>('idle');
  const [downloadingOS, setDownloadingOS] = useState<SelectedOS | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<SupportedCurrency>('USD');
  const [rates, setRates] = useState<CurrencyRates>(() => getDefaultCurrencyRates());
  const [ratesSource, setRatesSource] = useState<'live' | 'fallback'>('fallback');

  useEffect(() => {
    let active = true;
    fetch('/api/currency/rates')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !data.rates) return;
        setRates(sanitizeRatesMap(data.rates));
        setRatesSource(data.source === 'live' ? 'live' : 'fallback');
      })
      .catch(() => {
        // Keep static reference fallback rates silently
      });
    return () => {
      active = false;
    };
  }, []);

  const handleInstallOS = async (os: SelectedOS) => {
    setDownloadError(null);
    setSelectedInstallOS(os);
    if (isInstallable) {
      setInstallingOS(os);
      try {
        const result = await triggerInstallPrompt();
        if (result === 'accepted') {
          setInstallStatus('accepted');
        } else if (result === 'dismissed') {
          setInstallStatus('dismissed');
        } else {
          setInstallStatus('guide');
        }
      } finally {
        setInstallingOS(null);
      }
      return;
    }
    setInstallStatus('guide');
  };

  const handleOfflineZip = async (os: SelectedOS) => {
    if (downloadingOS) return;
    setDownloadError(null);
    setDownloadingOS(os);
    const filename = os === 'windows' ? 'JARVIS-Windows.zip' : 'JARVIS-macOS.zip';
    try {
      const response = await fetch(`/api/download/${os}`);
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || 'Errore durante la preparazione del pacchetto.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Impossibile scaricare l’archivio in questo momento.'
      );
    } finally {
      setDownloadingOS(null);
    }
  };

  const handleAccessFromPackages = (os?: SelectedOS) => {
    setDownloadModalOpen(false);
    if (os) {
      onSelectOS(os);
    } else {
      onAccess();
    }
  };

  useEffect(() => {
    if (!downloadModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDownloadModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [downloadModalOpen]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      data-testid="landing-page"
      style={{ fontFamily: 'var(--font-landing)' }}
      className="fixed inset-0 z-[9995] bg-white text-neutral-900 overflow-y-auto scroll-smooth"
    >
      {/* Fixed Clean White Navbar */}
      <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-6">
          {/* Left: Wordmark + Clean Nav Links */}
          <div className="flex items-center gap-8 min-w-0">
            <a
              href="#funzionalita"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('funzionalita');
              }}
              className="text-lg sm:text-xl font-extrabold tracking-[0.18em] text-black whitespace-nowrap shrink-0"
            >
              J.A.R.V.I.S
            </a>

            <nav aria-label="Navigazione principale" className="hidden lg:flex items-center gap-6">
              <button
                type="button"
                onClick={() => scrollToSection('funzionalita')}
                className="text-sm font-medium text-neutral-600 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Funzionalità
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('anteprima')}
                className="text-sm font-medium text-neutral-600 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Anteprima
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('come-funziona')}
                className="text-sm font-medium text-neutral-600 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Come funziona
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('requisiti')}
                className="text-sm font-medium text-neutral-600 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Requisiti
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="text-sm font-medium text-neutral-600 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                FAQ
              </button>
            </nav>
          </div>

          {/* Right: Scarica (Black Primary Button — Accedi lives inside Packages) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="px-4 sm:px-5 py-2 rounded-md bg-black hover:bg-neutral-800 text-white text-sm font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Scarica
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Chiudi menu' : 'Apri menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-md text-neutral-800 hover:bg-neutral-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-neutral-200 px-4 py-3 flex flex-col gap-1">
            {[
              { id: 'funzionalita', label: 'Funzionalità' },
              { id: 'anteprima', label: 'Anteprima' },
              { id: 'come-funziona', label: 'Come funziona' },
              { id: 'requisiti', label: 'Requisiti' },
              { id: 'faq', label: 'FAQ' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="text-left px-3 py-2.5 rounded-md text-sm font-medium text-neutral-800 hover:bg-neutral-100 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="pt-16">
        {/* Hero: 3-Column Vertical Storefront Showcase framed on pure white */}
        <section
          id="funzionalita"
          aria-label="Panoramica funzionalità principali"
          className="bg-white p-3 sm:p-4 border-b border-neutral-200"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 min-h-[calc(100vh-6rem)]">
            {SHOWCASE_PANELS.map((panel, index) => {
              const targetId = index === 0 ? 'download' : index === 1 ? 'come-funziona' : 'requisiti';
              return (
                <button
                  key={panel.id}
                  type="button"
                  onClick={() => scrollToSection(targetId)}
                  className="group relative overflow-hidden rounded-xl text-left flex flex-col justify-end min-h-[420px] md:min-h-[calc(100vh-6rem)] bg-black hover:bg-neutral-900 transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                >
                  {/* Content anchored cleanly at bottom */}
                  <div className="relative z-10 p-7 sm:p-9 lg:p-10 flex flex-col gap-3">
                    <h2
                      className="text-3xl sm:text-4xl lg:text-[2.5rem] font-extrabold text-white tracking-tight leading-[1.06]"
                      style={{ textWrap: 'balance' }}
                    >
                      {panel.title}
                    </h2>
                    <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-[36ch]">
                      {panel.subtitle}
                    </p>
                    <span className="mt-2 self-start inline-flex items-center gap-2 px-4 py-2 rounded-md bg-black border border-white/25 group-hover:bg-white group-hover:text-black text-white text-xs sm:text-sm font-semibold transition-colors">
                      {panel.cta}
                      <ArrowRight
                        size={15}
                        className="transition-transform duration-200 group-hover:translate-x-1"
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Workspace Demo Preview */}
        <section
          id="anteprima"
          aria-label="Anteprima dimostrativa dell'interfaccia J.A.R.V.I.S"
          className="scroll-mt-16 bg-white border-b border-neutral-200"
        >
          <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-12 sm:py-14">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-7">
              <div className="max-w-2xl">
                <h2
                  className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-black mb-2"
                  style={{ textWrap: 'balance' }}
                >
                  Un’interfaccia pulita, pensata per pensare
                </h2>
                <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                  Visualizza cartelle, documenti, progetti e memoria in un’unica rete neurale 3D su fondo chiaro. Ogni elemento resta collegato, consultabile e sotto il tuo controllo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDownloadModalOpen(true)}
                className="self-start md:self-auto px-5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Scarica J.A.R.V.I.S
                <ArrowRight size={15} />
              </button>
            </div>

            <figure className="max-w-[1020px] mx-auto rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.08)]">
              <img
                src="/assets/aistudio/minimal-ui_97a719ab.png"
                alt="Anteprima dimostrativa dell’interfaccia J.A.R.V.I.S con rete neurale 3D su sfondo bianco, nodi collegati come Note _raw, Preventivi & Clienti, CAD Studio, Business Core e Piano_Settimanale.md, e dock degli strumenti in basso"
                className="w-full h-auto block select-none"
                draggable={false}
              />
            </figure>
          </div>
        </section>

        {/* Download & OS Selection Section */}
        <section
          id="download"
          className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 sm:py-24 border-b border-neutral-200"
        >
          <div className="mb-10 max-w-2xl">
            <h2
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-black mb-3"
              style={{ textWrap: 'balance' }}
            >
              Scegli il pacchetto per il tuo sistema
            </h2>
            <p className="text-base text-neutral-600 leading-relaxed">
              Installa l’icona di J.A.R.V.I.S direttamente sul tuo computer concedendo il permesso richiesto dal browser. Appena la apri trovi subito la zona di accesso.
            </p>
          </div>

          <PackageCards
            currency={currency}
            rates={rates}
            ratesSource={ratesSource}
            onCurrencyChange={setCurrency}
            selectorId="section"
            isInstallable={isInstallable}
            isInstalled={isInstalled}
            installingOS={installingOS}
            selectedInstallOS={selectedInstallOS}
            installStatus={installStatus}
            downloadingOS={downloadingOS}
            downloadError={downloadError}
            onInstallOS={handleInstallOS}
            onDownloadOfflineZip={handleOfflineZip}
            onAccess={handleAccessFromPackages}
          />
        </section>

        {/* How It Works */}
        <section
          id="come-funziona"
          className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-b border-neutral-200"
        >
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-10">
            Come funziona
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.number} className="border-t border-neutral-300 pt-5">
                <span className="text-xs font-bold text-black tabular-nums block mb-2">
                  {step.number}.
                </span>
                <h3 className="text-lg font-bold text-black mb-2">{step.title}</h3>
                <p className="text-sm text-neutral-600 leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* System Requirements */}
        <section
          id="requisiti"
          className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 border-b border-neutral-200"
        >
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-8">
            Requisiti di sistema
          </h2>
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-700">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">Componente</th>
                  <th className="py-3.5 px-5 font-semibold">Windows</th>
                  <th className="py-3.5 px-5 font-semibold">macOS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-neutral-900">
                <tr>
                  <td className="py-3.5 px-5 text-neutral-500">Sistema operativo</td>
                  <td className="py-3.5 px-5 tabular-nums">Windows 10 / 11 (64-bit)</td>
                  <td className="py-3.5 px-5">macOS 13+ (Apple Silicon &amp; Intel)</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-neutral-500">Runtime consigliato</td>
                  <td className="py-3.5 px-5 tabular-nums">Node.js 20+ (LTS 22)</td>
                  <td className="py-3.5 px-5 tabular-nums">Node.js 20+ (LTS 22)</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-neutral-500">Memoria RAM</td>
                  <td className="py-3.5 px-5 tabular-nums">8 GB min (16 GB consigliati)</td>
                  <td className="py-3.5 px-5 tabular-nums">8 GB min (16 GB consigliati)</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-neutral-500">Sicurezza account</td>
                  <td className="py-3.5 px-5">Chiavi solo in .env · Hash scrypt server</td>
                  <td className="py-3.5 px-5">Chiavi solo in .env · Hash scrypt server</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-6 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={15} className="text-black" /> Nessun dato o chiave precaricati
            </span>
            <span className="inline-flex items-center gap-2">
              <Lock size={15} className="text-black" /> Controllo completo su file e cartelle autorizzate
            </span>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-[900px] mx-auto px-5 sm:px-8 py-20">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-8">
            Domande frequenti
          </h2>
          <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer hover:opacity-75 transition-opacity"
                  >
                    <span className="text-sm sm:text-base font-semibold text-black">{item.q}</span>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-neutral-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-black' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-neutral-600 leading-relaxed pr-8">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet White Footer */}
      <footer className="bg-neutral-50 border-t border-neutral-200">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-600">
          <div className="flex items-center gap-4">
            <span className="text-sm font-extrabold tracking-[0.18em] text-black">J.A.R.V.I.S</span>
            <span aria-hidden="true">·</span>
            <span>Starter Clean Package</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => scrollToSection('funzionalita')}
              className="hover:text-black transition-colors cursor-pointer"
            >
              Funzionalità
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="hover:text-black transition-colors cursor-pointer"
            >
              Pacchetti
            </button>
            <span aria-hidden="true">·</span>
            <span>LICENSE · SECURITY · PRIVACY</span>
          </div>
        </div>
      </footer>

      {/* Download / OS Picker Modal (White & Black) */}
      {downloadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scegli il sistema operativo"
          data-testid="download-modal"
          onClick={() => setDownloadModalOpen(false)}
          className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-black tracking-tight">
                  Scarica J.A.R.V.I.S
                </h2>
                <p className="text-sm text-neutral-600 mt-1">
                  Seleziona il sistema operativo per avviare subito la configurazione iniziale.
                </p>
              </div>
              <button
                type="button"
                aria-label="Chiudi finestra download"
                onClick={() => setDownloadModalOpen(false)}
                className="p-2 rounded-lg text-neutral-500 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <PackageCards
              currency={currency}
              rates={rates}
              ratesSource={ratesSource}
              onCurrencyChange={setCurrency}
              selectorId="modal"
              isInstallable={isInstallable}
              isInstalled={isInstalled}
              installingOS={installingOS}
              selectedInstallOS={selectedInstallOS}
              installStatus={installStatus}
              downloadingOS={downloadingOS}
              downloadError={downloadError}
              onInstallOS={handleInstallOS}
              onDownloadOfflineZip={handleOfflineZip}
              onAccess={handleAccessFromPackages}
            />
          </div>
        </div>
      )}
    </div>
  );
}
