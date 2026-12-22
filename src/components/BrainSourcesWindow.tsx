import { useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  AppWindow,
  FileText,
  Folder,
  FolderKanban,
  Lock,
  Network,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  canAuthorizeSource,
  MAX_BRAIN_NODES,
  type BrainSourceCategory,
  type BrainSourceNode,
} from '../features/jarvis_abilities/secondbrain';
import type { Position } from '../types/ada';

interface BrainSourcesWindowProps {
  sources: BrainSourceNode[];
  selectedSourceId: string | null;
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onAddSource: (node: BrainSourceNode) => void;
  onToggleSource: (id: string) => void;
  onToggleReadOnly: (id: string) => void;
  onDeleteSource: (id: string) => void;
  onPulseNode: (id: string) => void;
}

const CATEGORY_META: Record<BrainSourceCategory, { label: string; color: string; placeholder: string }> = {
  project: { label: 'Progetto', color: 'text-sky-700 border-sky-200 bg-sky-50', placeholder: 'es. Projects/E-Commerce_Q4' },
  folder: { label: 'Cartella', color: 'text-teal-700 border-teal-200 bg-teal-50', placeholder: 'es. C:\\Users\\USER\\Documents\\_raw' },
  app: { label: 'App PC', color: 'text-blue-700 border-blue-200 bg-blue-50', placeholder: 'es. Notion, Excel, Outlook' },
  file: { label: 'File', color: 'text-emerald-700 border-emerald-200 bg-emerald-50', placeholder: 'es. listino_clienti.csv' },
};

function CategoryIcon({ category }: { category: BrainSourceCategory }) {
  switch (category) {
    case 'project':
      return <FolderKanban size={13} className="text-sky-600 shrink-0" />;
    case 'folder':
      return <Folder size={13} className="text-teal-600 shrink-0" />;
    case 'app':
      return <AppWindow size={13} className="text-blue-600 shrink-0" />;
    case 'file':
      return <FileText size={13} className="text-emerald-600 shrink-0" />;
  }
}

export default function BrainSourcesWindow({
  sources,
  selectedSourceId,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onAddSource,
  onToggleSource,
  onToggleReadOnly,
  onDeleteSource,
  onPulseNode,
}: BrainSourcesWindowProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BrainSourceCategory>('folder');
  const [pathOrRef, setPathOrRef] = useState('');
  const [summary, setSummary] = useState('');
  const [readOnly, setReadOnly] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleManualAdd = () => {
    if (sources.length >= MAX_BRAIN_NODES) {
      setFeedback({ type: 'error', text: `Capacità massima raggiunta (${MAX_BRAIN_NODES} nodi). Rimuovi una fonte per aggiungerne un’altra.` });
      return;
    }
    const check = canAuthorizeSource({ name, category, pathOrRef, summary, readOnly });
    if (!check.allowed || !check.node) {
      setFeedback({ type: 'error', text: check.reason || 'Risorsa non consentita.' });
      return;
    }
    onAddSource(check.node);
    onPulseNode(check.node.id);
    setName('');
    setPathOrRef('');
    setSummary('');
    setFeedback({
      type: 'ok',
      text: check.forcedReadOnly
        ? `Aggiunta "${check.node.name}" con blocco _raw in sola lettura attivo.`
        : `Risorsa "${check.node.name}" collegata alla rete neurale.`,
    });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (sources.length >= MAX_BRAIN_NODES) {
      setFeedback({ type: 'error', text: `Capacità massima raggiunta (${MAX_BRAIN_NODES} nodi).` });
      e.target.value = '';
      return;
    }
    try {
      const content = await file.text();
      const clipped = content.length > 24000 ? `${content.slice(0, 24000)}\n... [troncato]` : content;
      const check = canAuthorizeSource({
        name: file.name,
        category: 'file',
        pathOrRef: file.name,
        summary: `File locale caricato (${Math.max(1, Math.round(file.size / 1024))} KB)`,
        content: clipped,
        readOnly: true,
      });
      if (!check.allowed || !check.node) {
        setFeedback({ type: 'error', text: check.reason || 'Impossibile caricare il file.' });
        return;
      }
      onAddSource(check.node);
      onPulseNode(check.node.id);
      setFeedback({ type: 'ok', text: `File "${file.name}" letto e collegato al cervello J.A.R.V.I.S.` });
    } catch {
      setFeedback({ type: 'error', text: 'Impossibile leggere il file selezionato.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <section
      id="sources-window"
      aria-label="Fonti autorizzate della rete neurale"
      onMouseDown={onMouseDown}
      className="absolute flex flex-col rounded-2xl bg-white border border-slate-200 shadow-[0_14px_45px_rgba(15,23,42,0.12)] overflow-hidden pointer-events-auto"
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
        className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-slate-900">
          <Network size={14} className="text-sky-600" />
          <span>FONTI AUTORIZZATE ({sources.filter((s) => s.enabled).length}/{MAX_BRAIN_NODES})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi finestra Fonti"
          className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar text-xs bg-white">
        {/* Manual Add Form */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] tracking-[0.14em] text-sky-700 font-bold">
              AGGIUNGI A MANO CIÒ CHE J.A.R.V.I.S PUÒ LEGGERE
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold cursor-pointer shrink-0"
            >
              <Upload size={11} />
              Carica file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.py,.log"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-500">Categoria</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BrainSourceCategory)}
                className="w-full rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1.5 text-slate-900 outline-none"
              >
                <option value="folder">Cartella</option>
                <option value="project">Progetto</option>
                <option value="app">App PC</option>
                <option value="file">File (riferimento)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-500">Nome nodo</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="es. Fatture 2026"
                className="w-full rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1.5 text-slate-900 outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] text-slate-500">Percorso, app o riferimento</span>
            <input
              type="text"
              value={pathOrRef}
              onChange={(e) => setPathOrRef(e.target.value)}
              placeholder={CATEGORY_META[category].placeholder}
              className="w-full rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1.5 text-slate-900 outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] text-slate-500">Nota / Contenuto sintetico (opzionale)</span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Cosa contiene questa risorsa?"
              className="w-full rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1.5 text-slate-900 outline-none"
            />
          </label>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[10px] text-amber-700 cursor-pointer">
              <input
                type="checkbox"
                checked={readOnly}
                onChange={(e) => setReadOnly(e.target.checked)}
                className="accent-amber-600"
              />
              <Lock size={11} />
              <span>Sola lettura (_raw)</span>
            </label>
            <button
              type="button"
              onClick={handleManualAdd}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-[10px] tracking-wider cursor-pointer"
            >
              <Plus size={12} />
              Collega Nodo
            </button>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-1.5 rounded px-2.5 py-1.5 text-[10px] border ${
                feedback.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {feedback.type === 'error' && <ShieldAlert size={12} className="shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Connected Nodes List */}
        <div className="space-y-1.5">
          {sources.map((src) => {
            const isSelected = selectedSourceId === src.id;
            const meta = CATEGORY_META[src.category];
            return (
              <div
                key={src.id}
                className={`rounded-lg border p-2.5 transition-colors ${
                  isSelected
                    ? 'border-sky-500 bg-sky-50/70'
                    : src.enabled
                      ? 'border-slate-200 bg-white hover:border-sky-300'
                      : 'border-slate-100 bg-slate-50 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPulseNode(src.id)}
                    className="flex items-start gap-2 text-left min-w-0 cursor-pointer"
                  >
                    <CategoryIcon category={src.category} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{src.name}</span>
                        <span className={`px-1.5 py-0 rounded border text-[9px] font-bold ${meta.color}`}>
                          {meta.label}
                        </span>
                        {src.readOnly && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded border border-amber-200 bg-amber-50 text-amber-700 text-[9px]">
                            <Lock size={9} /> sola lettura
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 truncate mt-0.5">{src.pathOrRef}</p>
                      {(src.summary || src.content) && (
                        <p className="text-[10px] text-slate-600 line-clamp-2 mt-0.5">
                          {src.summary || src.content?.slice(0, 120)}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleReadOnly(src.id)}
                      title={src.readOnly ? 'Blocca/sblocca sola lettura' : 'Imposta sola lettura'}
                      aria-label={`Cambia sola lettura per ${src.name}`}
                      className={`p-1 rounded border text-[9px] cursor-pointer ${
                        src.readOnly
                          ? 'border-amber-300 text-amber-700 bg-amber-50'
                          : 'border-slate-200 text-slate-400 hover:text-amber-700'
                      }`}
                    >
                      <Lock size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSource(src.id)}
                      className={`px-2 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                        src.enabled
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {src.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSource(src.id)}
                      aria-label={`Rimuovi ${src.name}`}
                      className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Honest guardrail note */}
        <p className="text-[10px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2">
          Guardrail <span className="text-amber-700 font-bold">HANDS_OFF</span> attivi: terminali, password manager e registro di sistema vengono bloccati automaticamente. I file caricati qui sono letti realmente dal browser; l’accesso diretto al filesystem/app Windows richiede il bridge desktop locale.
        </p>
      </div>
    </section>
  );
}
