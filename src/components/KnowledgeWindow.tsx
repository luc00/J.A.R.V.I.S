import { useRef, useState, type MouseEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  FolderOpen,
  Phone,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  COMMUNICATION_STYLE_LABELS,
  FACT_CATEGORY_LABELS,
  type CommunicationStyle,
  type FactCategory,
  type KnowledgeFact,
  type KnowledgeGapReport,
  type MissingInfoItem,
  type ProfileFieldKey,
  type UserKnowledgeProfile,
} from '../features/jarvis_abilities/userProfile';
import type { Position } from '../types/ada';

export type KnowledgeTab = 'missing' | 'profile' | 'facts';

interface KnowledgeWindowProps {
  profile: UserKnowledgeProfile;
  facts: KnowledgeFact[];
  gapReport: KnowledgeGapReport;
  phoneNumber: string;
  activeTab: KnowledgeTab;
  onChangeTab: (tab: KnowledgeTab) => void;
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onUpdateProfileField: (field: ProfileFieldKey, value: string) => void;
  onUpdatePhoneNumber: (value: string) => void;
  onAddFact: (fact: { category: FactCategory; title: string; content: string }) => void;
  onDeleteFact: (id: string) => void;
  onOpenSources: () => void;
  onOpenReports: () => void;
}

const PRIORITY_META = {
  critical: {
    label: 'Importante',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    border: 'border-amber-200',
  },
  recommended: {
    label: 'Consigliato',
    dot: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    border: 'border-slate-200',
  },
  helpful: {
    label: 'Utile',
    dot: 'bg-slate-400',
    badge: 'bg-slate-50 text-slate-600 border-slate-200',
    border: 'border-slate-200',
  },
} as const;

export default function KnowledgeWindow({
  profile,
  facts,
  gapReport,
  phoneNumber,
  activeTab,
  onChangeTab,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onUpdateProfileField,
  onUpdatePhoneNumber,
  onAddFact,
  onDeleteFact,
  onOpenSources,
  onOpenReports,
}: KnowledgeWindowProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [factCategory, setFactCategory] = useState<FactCategory>('business');
  const [factTitle, setFactTitle] = useState('');
  const [factContent, setFactContent] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => {
      setSavedNotice((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleSaveGap = (item: MissingInfoItem) => {
    const raw = (drafts[item.id] || '').trim();
    if (!raw) return;

    if (item.target === 'phone') {
      onUpdatePhoneNumber(raw);
      flashNotice('Numero salvato. Ora so dove raggiungerti.');
    } else if (item.target === 'fact') {
      onAddFact({
        category: 'business',
        title: 'Contesto operativo',
        content: raw,
      });
      flashNotice('Perfetto, l’ho aggiunto ai miei appunti.');
    } else if (item.target === 'profile' && item.fieldKey) {
      onUpdateProfileField(item.fieldKey, raw);
      flashNotice(`Salvato: "${item.label}".`);
    }

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  };

  const handleSubmitFact = () => {
    const cleanTitle = factTitle.trim();
    const cleanContent = factContent.trim();
    if (!cleanTitle || !cleanContent) return;
    onAddFact({
      category: factCategory,
      title: cleanTitle,
      content: cleanContent,
    });
    setFactTitle('');
    setFactContent('');
    flashNotice(`Ho memorizzato "${cleanTitle}".`);
  };

  const handleUploadNoteFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files).slice(0, 5)) {
      try {
        const text = await file.text();
        const trimmed = text.trim();
        if (!trimmed) continue;
        onAddFact({
          category: 'business',
          title: file.name,
          content: trimmed.slice(0, 6000),
        });
      } catch {
        // Ignore unreadable file
      }
    }
    flashNotice('Appunti importati nella memoria di J.A.R.V.I.S.');
  };

  return (
    <section
      id="knowledge"
      aria-label="Memoria, profilo e informazioni mancanti di J.A.R.V.I.S"
      onMouseDown={onMouseDown}
      className="fixed bg-white border border-slate-200 rounded-2xl shadow-[0_16px_44px_rgba(15,23,42,0.12)] flex flex-col overflow-hidden pointer-events-auto"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        width,
        height,
        zIndex,
      }}
    >
      {/* Header */}
      <div
        data-drag-handle
        className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white cursor-move shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen size={15} className="text-sky-600 shrink-0" />
          <h2 className="text-xs font-bold tracking-[0.12em] text-slate-900 truncate">
            COSA SA J.A.R.V.I.S
          </h2>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 tabular-nums shrink-0">
            {gapReport.completenessPercent}%
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi finestra Memoria e Profilo"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <X size={15} />
        </button>
      </div>

      {/* Completeness Progress Bar */}
      <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-700 font-medium">
            {gapReport.missingItems.length === 0
              ? 'Profilo completo — ti conosco bene.'
              : `Mi mancano ancora ${gapReport.missingItems.length} dettagli${
                  gapReport.criticalMissingCount > 0
                    ? ` (${gapReport.criticalMissingCount} importanti)`
                    : ''
                }.`}
          </span>
          <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
            {gapReport.filledCount}/{gapReport.totalTrackedCount}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${gapReport.completenessPercent}%` }}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-white shrink-0 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => onChangeTab('missing')}
          className={`py-2.5 px-2 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'missing'
              ? 'border-sky-600 text-sky-700 bg-sky-50/40'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Sparkles size={12} />
          <span className="truncate">Mancanti ({gapReport.missingItems.length})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('profile')}
          className={`py-2.5 px-2 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'profile'
              ? 'border-sky-600 text-sky-700 bg-sky-50/40'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <UserRound size={12} />
          <span className="truncate">Profilo</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('facts')}
          className={`py-2.5 px-2 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'facts'
              ? 'border-sky-600 text-sky-700 bg-sky-50/40'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Plus size={12} />
          <span className="truncate">Note ({facts.length})</span>
        </button>
      </div>

      {/* Transient feedback banner */}
      {savedNotice && (
        <div className="mx-3 mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-1.5 shrink-0 animate-node-pop">
          <Check size={13} className="shrink-0" />
          <span className="truncate">{savedNotice}</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar bg-white">
        {activeTab === 'missing' && (
          <>
            {gapReport.missingItems.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
                <p className="text-xs font-bold text-slate-900">
                  Ho già tutto l’essenziale su di te e sul tuo lavoro.
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Puoi sempre aggiungere nuovi dettagli nella scheda <strong>Profilo</strong> o caricare appunti liberi in <strong>Note</strong>.
                </p>
              </div>
            ) : (
              gapReport.missingItems.map((item) => {
                const meta = PRIORITY_META[item.priority];
                const val = drafts[item.id] ?? '';
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border ${meta.border} bg-white p-3 space-y-2 shadow-[0_2px_10px_rgba(15,23,42,0.03)]`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${meta.dot} shrink-0`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span
                        className={`text-[9px] font-bold uppercase tracking-[0.06em] px-1.5 py-0.5 rounded border shrink-0 ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-800 leading-snug">{item.question}</p>
                    <p className="text-[10px] text-slate-500 leading-snug">{item.whyItMatters}</p>

                    {item.target === 'sources' ? (
                      <button
                        type="button"
                        onClick={onOpenSources}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <FolderOpen size={13} />
                        <span>Apri Fonti e collega cartella</span>
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        {item.inputType === 'textarea' ? (
                          <textarea
                            rows={2}
                            value={val}
                            onChange={(e) => setDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                            placeholder={item.placeholder}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none resize-none"
                          />
                        ) : (
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => setDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveGap(item);
                              }
                            }}
                            placeholder={item.placeholder}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none"
                          />
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={!val.trim()}
                            onClick={() => handleSaveGap(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Check size={12} />
                            <span>Salva</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-4">
            {/* Identità & Tono */}
            <ProfileSection icon={<UserRound size={13} className="text-sky-600" />} title="Chi sei e come parlarti">
              <FieldInput
                label="Come vuoi che ti chiami"
                value={profile.preferredName}
                placeholder="es. Luca"
                onChange={(v) => onUpdateProfileField('preferredName', v)}
              />
              <FieldInput
                label="Ruolo"
                value={profile.role}
                placeholder="es. Fondatore / responsabile tecnico"
                onChange={(v) => onUpdateProfileField('role', v)}
              />
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Stile delle mie risposte
                </label>
                <select
                  value={profile.communicationStyle}
                  onChange={(e) =>
                    onUpdateProfileField('communicationStyle', e.target.value as CommunicationStyle)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                >
                  {(Object.keys(COMMUNICATION_STYLE_LABELS) as CommunicationStyle[]).map((style) => (
                    <option key={style} value={style}>
                      {COMMUNICATION_STYLE_LABELS[style]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FieldInput
                  label="Città / fuso orario"
                  value={profile.cityTimezone}
                  placeholder="Milano"
                  onChange={(v) => onUpdateProfileField('cityTimezone', v)}
                />
                <FieldInput
                  label="Email"
                  value={profile.email}
                  placeholder="tu@azienda.it"
                  onChange={(v) => onUpdateProfileField('email', v)}
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1 truncate">
                  <Phone size={11} className="text-emerald-600 shrink-0" />
                  Numero emergenze: <strong className="text-slate-800">{phoneNumber || 'Non impostato'}</strong>
                </span>
                <button
                  type="button"
                  onClick={onOpenReports}
                  className="text-sky-700 hover:underline font-semibold shrink-0 cursor-pointer"
                >
                  Modifica
                </button>
              </div>
            </ProfileSection>

            {/* Business */}
            <ProfileSection icon={<Briefcase size={13} className="text-teal-600" />} title="Business e obiettivi">
              <div className="grid grid-cols-2 gap-2">
                <FieldInput
                  label="Azienda / brand"
                  value={profile.companyName}
                  placeholder="es. Studio Nova"
                  onChange={(v) => onUpdateProfileField('companyName', v)}
                />
                <FieldInput
                  label="Settore"
                  value={profile.sector}
                  placeholder="es. Stampa 3D"
                  onChange={(v) => onUpdateProfileField('sector', v)}
                />
              </div>
              <FieldTextarea
                label="Cosa vendi o offri"
                value={profile.offerings}
                placeholder="Descrivi prodotti, servizi e punti di forza..."
                onChange={(v) => onUpdateProfileField('offerings', v)}
              />
              <FieldInput
                label="Clienti ideali"
                value={profile.idealClients}
                placeholder="A chi ti rivolgi?"
                onChange={(v) => onUpdateProfileField('idealClients', v)}
              />
              <FieldTextarea
                label="Obiettivi dei prossimi mesi"
                value={profile.goals}
                placeholder="Es. fatturato, lanci, nuovi clienti..."
                onChange={(v) => onUpdateProfileField('goals', v)}
              />
              <div className="grid grid-cols-2 gap-2">
                <FieldInput
                  label="Prezzi / budget"
                  value={profile.pricingOrBudget}
                  placeholder="es. 80€/h, min 500€"
                  onChange={(v) => onUpdateProfileField('pricingOrBudget', v)}
                />
                <FieldInput
                  label="KPI settimanali"
                  value={profile.kpis}
                  placeholder="es. preventivi chiusi"
                  onChange={(v) => onUpdateProfileField('kpis', v)}
                />
              </div>
            </ProfileSection>

            {/* Team */}
            <ProfileSection icon={<Users size={13} className="text-blue-600" />} title="Team, clienti e partner">
              <FieldTextarea
                label="Persone chiave e ruoli"
                value={profile.keyPeople}
                placeholder="Chi collabora con te?"
                onChange={(v) => onUpdateProfileField('keyPeople', v)}
              />
              <FieldInput
                label="Fornitori o partner fissi"
                value={profile.suppliersOrPartners}
                placeholder="es. fornitore materiali, commercialista..."
                onChange={(v) => onUpdateProfileField('suppliersOrPartners', v)}
              />
              <FieldInput
                label="Regole di approvazione"
                value={profile.approvalRules}
                placeholder="es. sopra 1.000€ passa sempre da me"
                onChange={(v) => onUpdateProfileField('approvalRules', v)}
              />
            </ProfileSection>

            {/* Agenda */}
            <ProfileSection icon={<Clock size={13} className="text-emerald-600" />} title="Orari e agenda">
              <div className="grid grid-cols-2 gap-2">
                <FieldInput
                  label="Orari lavorativi"
                  value={profile.workingHours}
                  placeholder="Lun-Ven 09:00-18:00"
                  onChange={(v) => onUpdateProfileField('workingHours', v)}
                />
                <FieldInput
                  label="Durata call (min)"
                  value={profile.defaultMeetingMinutes}
                  placeholder="30"
                  onChange={(v) => onUpdateProfileField('defaultMeetingMinutes', v)}
                />
              </div>
              <FieldInput
                label="Giorni preferiti per call"
                value={profile.meetingDays}
                placeholder="es. Martedì e giovedì"
                onChange={(v) => onUpdateProfileField('meetingDays', v)}
              />
              <FieldInput
                label="Fasce da proteggere"
                value={profile.protectedTime}
                placeholder="es. pausa 13-14, mattine focus"
                onChange={(v) => onUpdateProfileField('protectedTime', v)}
              />
            </ProfileSection>

            {/* Regole */}
            <ProfileSection icon={<Shield size={13} className="text-amber-600" />} title="Regole e contesto libero">
              <FieldTextarea
                label="Quando chiamarti al telefono"
                value={profile.urgentCallCriteria}
                placeholder="Solo per scadenze saltate, problemi clienti VIP..."
                onChange={(v) => onUpdateProfileField('urgentCallCriteria', v)}
              />
              <FieldTextarea
                label="Cosa non fare mai"
                value={profile.neverDo}
                placeholder="Azioni vietate o da confermare sempre..."
                onChange={(v) => onUpdateProfileField('neverDo', v)}
              />
              <FieldTextarea
                label="Cosa posso fare in autonomia"
                value={profile.autonomousDecisions}
                placeholder="Bozze, riassunti, promemoria..."
                onChange={(v) => onUpdateProfileField('autonomousDecisions', v)}
              />
              <FieldTextarea
                label="Altro che dovrei sapere su di te"
                value={profile.extraContext}
                rows={3}
                placeholder="Scrivi liberamente tutto quello che vuoi che ricordi..."
                onChange={(v) => onUpdateProfileField('extraContext', v)}
              />
            </ProfileSection>

            <p className="text-[10px] text-slate-400 text-center pb-1">
              Tutto si salva automaticamente nel browser e viene ricordato da J.A.R.V.I.S.
            </p>
          </div>
        )}

        {activeTab === 'facts' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-600">
                  Insegna qualcosa di nuovo
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadNoteFile(e.target.files);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-semibold text-slate-700 cursor-pointer"
                >
                  <Upload size={11} />
                  <span>Importa file</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Categoria nota"
                  value={factCategory}
                  onChange={(e) => setFactCategory(e.target.value as FactCategory)}
                  className="col-span-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] text-slate-900 outline-none focus:border-sky-500"
                >
                  {(Object.keys(FACT_CATEGORY_LABELS) as FactCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {FACT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Titolo nota"
                  value={factTitle}
                  onChange={(e) => setFactTitle(e.target.value)}
                  placeholder="Titolo (es. Listino 2026)"
                  className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500"
                />
              </div>

              <textarea
                rows={3}
                aria-label="Contenuto nota"
                value={factContent}
                onChange={(e) => setFactContent(e.target.value)}
                placeholder="Scrivi qui tutto quello che vuoi che J.A.R.V.I.S ricordi: listini, FAQ clienti, abitudini, procedure, scadenze..."
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 resize-none"
              />

              <button
                type="button"
                disabled={!factTitle.trim() || !factContent.trim()}
                onClick={handleSubmitFact}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus size={13} />
                <span>Salva in memoria</span>
              </button>
            </div>

            {facts.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-slate-500 space-y-1">
                <AlertCircle size={18} className="mx-auto text-slate-300" />
                <p>Non ci sono ancora note extra.</p>
                <p className="text-[10px] text-slate-400">
                  Puoi aggiungerne quante ne vuoi qui sopra o dirmele direttamente in chat.
                </p>
              </div>
            ) : (
              facts.map((fact) => (
                <div
                  key={fact.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-1 animate-node-pop"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate">{fact.title}</span>
                        <span className="text-[9px] font-semibold uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {FACT_CATEGORY_LABELS[fact.category]}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFact(fact.id)}
                      aria-label={`Elimina nota ${fact.title}`}
                      className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 whitespace-pre-wrap leading-relaxed break-words">
                    {fact.content}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function ProfileSection({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 border-b border-slate-100 pb-1.5">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}

function FieldInput({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="block text-[10px] font-semibold text-slate-500 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  placeholder,
  rows = 2,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  rows?: number;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="block text-[10px] font-semibold text-slate-500 mb-1">{label}</label>
      <textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none resize-none"
      />
    </div>
  );
}
