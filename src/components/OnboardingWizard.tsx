import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import {
  buildCleanEnvTemplate,
  validateOnboardingInput,
  type OnboardingConfig,
  type ServerSetupStatus,
} from '../utils/onboardingState';

interface OnboardingWizardProps {
  initialConfig: OnboardingConfig;
  onComplete: (config: OnboardingConfig, sessionToken?: string) => void;
}

type Step = 1 | 2 | 3;

export default function OnboardingWizard({ initialConfig, onComplete }: OnboardingWizardProps) {
  const [step, setStep] = useState<Step>(1);
  const [workspaceName, setWorkspaceName] = useState(initialConfig.workspaceName);
  const [ownerName, setOwnerName] = useState(initialConfig.ownerName);
  const [preferredAddress, setPreferredAddress] = useState(initialConfig.preferredAddress || 'signore');
  const [cityTimezone, setCityTimezone] = useState(initialConfig.cityTimezone || 'Europe/Rome');
  const [email, setEmail] = useState(initialConfig.email);
  const [phoneNumber, setPhoneNumber] = useState(initialConfig.phoneNumber);

  const [protectAccount, setProtectAccount] = useState(false);
  const [accountUsername, setAccountUsername] = useState(initialConfig.accountUsername || 'admin');
  const [accountPasscode, setAccountPasscode] = useState('');
  const [accountConfirm, setAccountConfirm] = useState('');
  const [accountClaimToken, setAccountClaimToken] = useState<string | undefined>(undefined);
  const [accountFeedback, setAccountFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [claiming, setClaiming] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [setupStatus, setSetupStatus] = useState<ServerSetupStatus | null>(null);
  const [checkingEnv, setCheckingEnv] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const fetchSetupStatus = useCallback(async () => {
    setCheckingEnv(true);
    try {
      const res = await fetch('/api/setup/status');
      if (res.ok) {
        const data = (await res.json()) as ServerSetupStatus;
        setSetupStatus(data);
      }
    } catch {
      setSetupStatus(null);
    } finally {
      setCheckingEnv(false);
    }
  }, []);

  useEffect(() => {
    void fetchSetupStatus();
  }, [fetchSetupStatus]);

  const handleNextFromStep1 = () => {
    const check = validateOnboardingInput({
      workspaceName,
      ownerName,
      email,
      phoneNumber,
    });
    if (!check.valid) {
      setErrors(check.errors as Record<string, string>);
      return;
    }
    setErrors({});
    setStep(2);
  };

  const handleClaimAccount = async () => {
    setAccountFeedback(null);
    if (accountUsername.trim().length < 2) {
      setAccountFeedback({ tone: 'error', text: 'Inserisci un nome utente di almeno 2 caratteri.' });
      return;
    }
    if (accountPasscode.length < 8) {
      setAccountFeedback({ tone: 'error', text: 'La password deve avere almeno 8 caratteri.' });
      return;
    }
    if (accountPasscode !== accountConfirm) {
      setAccountFeedback({ tone: 'error', text: 'Le due password non coincidono.' });
      return;
    }
    setClaiming(true);
    try {
      const res = await fetch('/api/setup/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: accountUsername.trim(),
          passcode: accountPasscode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        error?: string;
        note?: string;
      };
      if (!res.ok || !data.ok) {
        setAccountFeedback({ tone: 'error', text: data.error || 'Impossibile configurare l’account locale.' });
        return;
      }
      setAccountClaimToken(data.token);
      setAccountPasscode('');
      setAccountConfirm('');
      setAccountFeedback({
        tone: 'ok',
        text: data.note || 'Account protetto attivato lato server.',
      });
      void fetchSetupStatus();
    } catch {
      setAccountFeedback({ tone: 'error', text: 'Errore di rete verso il server locale.' });
    } finally {
      setClaiming(false);
    }
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(buildCleanEnvTemplate());
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      setCopiedEnv(false);
    }
  };

  const handleFinish = () => {
    const cleanPhone = phoneNumber.replace(/[\s().-]+/g, '').replace(/^00/, '+');
    const finalConfig: OnboardingConfig = {
      completed: true,
      workspaceName: workspaceName.trim(),
      ownerName: ownerName.trim(),
      preferredAddress: preferredAddress.trim() || 'signore',
      cityTimezone: cityTimezone.trim() || 'Europe/Rome',
      email: email.trim(),
      phoneNumber: cleanPhone,
      protectedAccountEnabled: protectAccount || Boolean(setupStatus?.protectedAccountConfigured),
      accountUsername: protectAccount ? accountUsername.trim() : '',
      completedAt: new Date().toISOString(),
    };
    onComplete(finalConfig, accountClaimToken);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurazione iniziale J.A.R.V.I.S"
      data-testid="onboarding-wizard"
      className="fixed inset-0 z-[9990] bg-white flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-[0_24px_70px_rgba(15,23,42,0.10)] p-6 sm:p-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-sky-700 text-[11px] font-bold tracking-[0.2em] uppercase mb-1">
              <Sparkles size={14} /> Primo Avvio • Clean Workspace
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[0.14em] text-slate-900">
              J.A.R.V.I.S SETUP
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Configura il tuo spazio di lavoro personale. Nessun dato precaricato, nessuna chiave nel browser.
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-bold text-slate-500 border border-slate-200 rounded-full px-2.5 py-1">
            {step} / 3
          </span>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2 mb-6 text-[10px] uppercase tracking-wider font-bold">
          {[
            { id: 1 as Step, label: 'Workspace', icon: User },
            { id: 2 as Step, label: 'Account', icon: Lock },
            { id: 3 as Step, label: 'Provider', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            const active = step === item.id;
            const done = step > item.id;
            return (
              <div
                key={item.id}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border transition-colors ${
                  active
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                {done ? <Check size={12} /> : <Icon size={12} />}
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>

        {/* Step 1: Workspace & Profile */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-workspace" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nome Workspace *
                </label>
                <input
                  id="ob-workspace"
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="es. Studio Nova"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
                {errors.workspaceName && (
                  <p className="text-[10px] text-red-600 mt-1">{errors.workspaceName}</p>
                )}
              </div>
              <div>
                <label htmlFor="ob-owner" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nome Titolare / Team *
                </label>
                <input
                  id="ob-owner"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="es. Mario Rossi"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
                {errors.ownerName && <p className="text-[10px] text-red-600 mt-1">{errors.ownerName}</p>}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-address" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Come vuoi essere chiamato
                </label>
                <input
                  id="ob-address"
                  type="text"
                  value={preferredAddress}
                  onChange={(e) => setPreferredAddress(e.target.value)}
                  placeholder="signore"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="ob-tz" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fuso orario
                </label>
                <input
                  id="ob-tz"
                  type="text"
                  value={cityTimezone}
                  onChange={(e) => setCityTimezone(e.target.value)}
                  placeholder="Europe/Rome"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-email" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Email (opzionale)
                </label>
                <input
                  id="ob-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@azienda.it"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
                {errors.email && <p className="text-[10px] text-red-600 mt-1">{errors.email}</p>}
              </div>
              <div>
                <label htmlFor="ob-phone" className="block text-[11px] font-bold text-slate-700 mb-1">
                  Telefono urgenze (opzionale)
                </label>
                <input
                  id="ob-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+390000000000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                />
                {errors.phoneNumber && <p className="text-[10px] text-red-600 mt-1">{errors.phoneNumber}</p>}
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="button"
                onClick={handleNextFromStep1}
                className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold tracking-wider uppercase cursor-pointer transition-colors"
              >
                Continua
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Protected Account */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 leading-relaxed">
              <div className="flex items-center gap-2 font-bold text-slate-900 mb-1">
                <ShieldCheck size={15} className="text-sky-600" /> Protezione Account &amp; Accesso
              </div>
              {setupStatus?.protectedAccountSource === 'env' ? (
                <p className="text-emerald-700">
                  <strong>WORKSPACE_ADMIN_PASSCODE</strong> è già configurato lato server e protegge questo ambiente.
                </p>
              ) : (
                <p>
                  Puoi creare subito una password locale protetta (salvata solo come hash <strong>scrypt</strong> lato
                  server, mai nel browser) oppure impostare{' '}
                  <code className="px-1 py-0.5 rounded bg-white border border-slate-200 text-[10px]">
                    WORKSPACE_ADMIN_PASSCODE
                  </code>{' '}
                  nel file <code className="px-1 py-0.5 rounded bg-white border border-slate-200 text-[10px]">.env</code>.
                </p>
              )}
            </div>

            {setupStatus?.protectedAccountSource !== 'env' && (
              <>
                <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={protectAccount}
                    onChange={(e) => setProtectAccount(e.target.checked)}
                    className="accent-sky-600 w-4 h-4"
                  />
                  <span>Voglio configurare un account locale protetto ora</span>
                </label>

                {protectAccount && (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4 bg-white">
                    <div>
                      <label htmlFor="ob-user" className="block text-[11px] font-bold text-slate-700 mb-1">
                        Nome utente locale
                      </label>
                      <input
                        id="ob-user"
                        type="text"
                        value={accountUsername}
                        onChange={(e) => setAccountUsername(e.target.value)}
                        placeholder="admin"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ob-pass" className="block text-[11px] font-bold text-slate-700 mb-1">
                          Password (min 8 caratteri)
                        </label>
                        <input
                          id="ob-pass"
                          type="password"
                          value={accountPasscode}
                          onChange={(e) => setAccountPasscode(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="ob-pass-confirm" className="block text-[11px] font-bold text-slate-700 mb-1">
                          Conferma password
                        </label>
                        <input
                          id="ob-pass-confirm"
                          type="password"
                          value={accountConfirm}
                          onChange={(e) => setAccountConfirm(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={claiming || Boolean(accountClaimToken)}
                      onClick={() => void handleClaimAccount()}
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      {accountClaimToken
                        ? 'Account protetto attivo'
                        : claiming
                          ? 'Salvataggio...'
                          : 'Attiva account protetto'}
                    </button>
                  </div>
                )}

                {accountFeedback && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-[11px] ${
                      accountFeedback.tone === 'ok'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-red-300 bg-red-50 text-red-700'
                    }`}
                  >
                    {accountFeedback.text}
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Indietro
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(3);
                  void fetchSetupStatus();
                }}
                className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold tracking-wider uppercase cursor-pointer transition-colors"
              >
                Continua
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Provider & Secrets (Server-side only) */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Le chiavi API restano sempre <strong>solo lato server</strong> nel file{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px]">.env</code> (o
                nei Secrets del provider).
              </p>
              <button
                type="button"
                onClick={() => void fetchSetupStatus()}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw size={11} className={checkingEnv ? 'animate-spin' : ''} /> Ricontrolla
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">GEMINI_API_KEY (AI, Voce, CAD, Web Agent)</span>
                {setupStatus?.geminiConfigured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[10px]">
                    <CheckCircle2 size={13} /> Configurata
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-[10px]">
                    <AlertCircle size={13} /> Da impostare in .env
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">APP_URL (Opzionale / Deploy)</span>
                <span className="text-[10px] font-bold text-slate-500">
                  {setupStatus?.appUrlConfigured ? 'Configurata' : 'Default locale'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">TWILIO_* (Chiamate cellulari reali)</span>
                <span className="text-[10px] font-bold text-slate-500">
                  {setupStatus?.twilioConfigured ? 'Attivo' : 'Modalità alert in-app'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Account Protetto</span>
                <span className="text-[10px] font-bold text-slate-500">
                  {setupStatus?.protectedAccountConfigured
                    ? setupStatus.protectedAccountSource === 'env'
                      ? 'Protetto (.env)'
                      : 'Protetto (sessione)'
                    : 'Non impostato'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Template .env (copia in .env locale)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyEnv()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[10px] font-bold text-sky-700 cursor-pointer"
                >
                  {copiedEnv ? <Check size={11} /> : <Copy size={11} />}
                  {copiedEnv ? 'Copiato' : 'Copia'}
                </button>
              </div>
              <pre className="text-[10px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5 overflow-x-auto">
                {buildCleanEnvTemplate()}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Indietro
              </button>
              <button
                type="button"
                onClick={handleFinish}
                className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold tracking-wider uppercase cursor-pointer transition-colors"
              >
                Completa setup e avvia J.A.R.V.I.S
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
