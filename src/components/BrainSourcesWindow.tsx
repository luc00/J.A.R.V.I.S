import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from 'react';
import {
  AppWindow,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderInput,
  FolderKanban,
  FolderOpen,
  Lock,
  Network,
  Plus,
  RefreshCw,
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
  type FolderFileEntry,
} from '../features/jarvis_abilities/secondbrain';
import {
  buildFolderNodeFromEntries,
  formatBytes,
  readBrowserFileListIntoFolders,
} from '../features/jarvis_abilities/folderReader';
import {
  readDirectoryHandle,
  readDroppedItemsIntoSources,
  supportsDirectoryPicker,
} from '../utils/folderDrop';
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
  onUpsertSource?: (node: BrainSourceNode) => void;
  onToggleSource: (id: string) => void;
  onToggleReadOnly: (id: string) => void;
  onDeleteSource: (id: string) => void;
  onPulseNode: (id: string) => void;
}

const CATEGORY_META: Record<BrainSourceCategory, { label: string; color: string; placeholder: string }> = {
  project: { label: 'Progetto', color: 'text-sky-700 border-sky-200 bg-sky-50', placeholder: 'es. Projects/GESTIONE_LUANCER' },
  folder: { label: 'Cartella', color: 'text-teal-700 border-teal-200 bg-teal-50', placeholder: 'es. C:\\Users\\USER\\Documents\\GESTIONE DENARO' },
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
  onUpsertSource,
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
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [previewFile, setPreviewFile] = useState<{ sourceName: string; file: FolderFileEntry } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  // Keep in-memory handles for live one-click folder re-reads in Chromium
  const dirHandlesRef = useRef<Map<string, FileSystemDirectoryHandle>>(new Map());

  useEffect(() => {
    if (selectedSourceId) {
      const target = sources.find((s) => s.id === selectedSourceId);
      if (target && Array.isArray(target.files) && target.files.length > 0) {
        setExpandedIds((prev) => new Set(prev).add(target.id));
      }
    }
  }, [selectedSourceId, sources]);

  const highlightNewNode = (id: string) => {
    setJustAddedId(id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === id ? null : curr));
    }, 900);
  };

  const commitFolderNode = (node: BrainSourceNode, readCount: number, totalCount: number, blockedCount: number) => {
    if (onUpsertSource) {
      onUpsertSource(node);
    } else {
      onAddSource(node);
    }
    onPulseNode(node.id);
    highlightNewNode(node.id);
    setExpandedIds((prev) => new Set(prev).add(node.id));
    const blockedNote = blockedCount > 0 ? `, ${blockedCount} bloccati per sicurezza` : '';
    setFeedback({
      type: 'ok',
      text: `Cartella "${node.name}" letta: ${readCount}/${totalCount} file di testo acquisiti${blockedNote}.`,
    });
  };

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
    highlightNewNode(check.node.id);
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

  const handlePickFolder = async () => {
    if (sources.length >= MAX_BRAIN_NODES) {
      setFeedback({ type: 'error', text: `Capacità massima raggiunta (${MAX_BRAIN_NODES} nodi).` });
      return;
    }

    if (supportsDirectoryPicker()) {
      try {
        setIsReading(true);
        const picker = (window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
        }).showDirectoryPicker;
        const handle = await picker({ mode: 'read' });
        const existing = sources.find(
          (s) => s.category === 'folder' && s.name.toLowerCase() === handle.name.toLowerCase()
        );
        const result = await readDirectoryHandle(handle, {
          readOnly,
          existingId: existing?.id,
        });
        dirHandlesRef.current.set(result.node.id, handle);
        commitFolderNode(result.node, result.readCount, result.node.files?.length ?? 0, result.blockedCount);
      } catch (err) {
        const errorName = (err as { name?: string })?.name;
        if (errorName === 'AbortError') return;
        // Fallback smoothly to webkitdirectory input (e.g., restricted iframe contexts)
        folderInputRef.current?.click();
      } finally {
        setIsReading(false);
      }
      return;
    }

    folderInputRef.current?.click();
  };

  const handleRefreshFolder = async (src: BrainSourceNode) => {
    const savedHandle = dirHandlesRef.current.get(src.id);
    if (!savedHandle) {
      await handlePickFolder();
      return;
    }
    try {
      setIsReading(true);
      const result = await readDirectoryHandle(savedHandle, {
        readOnly: src.readOnly,
        existingId: src.id,
      });
      commitFolderNode(result.node, result.readCount, result.node.files?.length ?? 0, result.blockedCount);
    } catch {
      setFeedback({
        type: 'error',
        text: `Permesso scaduto per "${src.name}". Ricollegala con "Collega cartella PC".`,
      });
    } finally {
      setIsReading(false);
    }
  };

  const handleFolderInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setIsReading(true);
    try {
      const results = await readBrowserFileListIntoFolders(fileList, { readOnly });
      let totalRead = 0;
      let totalFiles = 0;
      let totalBlocked = 0;
      for (const res of results) {
        const existing = sources.find(
          (s) => s.category === 'folder' && s.name.toLowerCase() === res.node.name.toLowerCase()
        );
        const node: BrainSourceNode = existing ? { ...res.node, id: existing.id } : res.node;
        if (onUpsertSource) onUpsertSource(node);
        else onAddSource(node);
        onPulseNode(node.id);
        highlightNewNode(node.id);
        setExpandedIds((prev) => new Set(prev).add(node.id));
        totalRead += res.readCount;
        totalFiles += node.files?.length ?? 0;
        totalBlocked += res.blockedCount;
      }
      setFeedback({
        type: 'ok',
        text:
          results.length === 1
            ? `Cartella "${results[0].node.name}" letta: ${totalRead}/${totalFiles} file di testo acquisiti${totalBlocked ? `, ${totalBlocked} bloccati` : ''}.`
            : `${results.length} cartelle collegate: ${totalRead}/${totalFiles} file di testo acquisiti.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Impossibile leggere la cartella selezionata.' });
    } finally {
      setIsReading(false);
      e.target.value = '';
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;
    if (sources.length >= MAX_BRAIN_NODES) {
      setFeedback({ type: 'error', text: `Capacità massima raggiunta (${MAX_BRAIN_NODES} nodi).` });
      e.target.value = '';
      return;
    }
    setIsReading(true);
    try {
      let added = 0;
      for (const file of selectedFiles) {
        const content = await file.text();
        const clipped = content.length > 24000 ? `${content.slice(0, 24000)}\n... [troncato]` : content;
        const check = canAuthorizeSource({
          name: file.name,
          category: 'file',
          pathOrRef: file.name,
          summary: `File locale caricato (${formatBytes(file.size)})`,
          content: clipped,
          readOnly: true,
        });
        if (!check.allowed || !check.node) continue;
        onAddSource(check.node);
        onPulseNode(check.node.id);
        highlightNewNode(check.node.id);
        added += 1;
      }
      setFeedback({
        type: 'ok',
        text:
          added === 1
            ? `File "${selectedFiles[0].name}" letto e collegato al cervello J.A.R.V.I.S.`
            : `${added} file letti e collegati al cervello J.A.R.V.I.S.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Impossibile leggere i file selezionati.' });
    } finally {
      setIsReading(false);
      e.target.value = '';
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setIsReading(true);
    try {
      const { folders, looseFiles } = await readDroppedItemsIntoSources(e.dataTransfer, { readOnly });
      let attachedFolders = 0;
      let attachedFiles = 0;
      let totalReadable = 0;

      for (const res of folders) {
        const existing = sources.find(
          (s) => s.category === 'folder' && s.name.toLowerCase() === res.node.name.toLowerCase()
        );
        const node: BrainSourceNode = existing ? { ...res.node, id: existing.id } : res.node;
        if (onUpsertSource) onUpsertSource(node);
        else onAddSource(node);
        onPulseNode(node.id);
        highlightNewNode(node.id);
        setExpandedIds((prev) => new Set(prev).add(node.id));
        attachedFolders += 1;
        totalReadable += res.readCount;
      }

      if (looseFiles.length > 0) {
        if (looseFiles.length === 1 && folders.length === 0) {
          const lf = looseFiles[0];
          const check = canAuthorizeSource({
            name: lf.name,
            category: 'file',
            pathOrRef: lf.name,
            summary: `File trascinato (${formatBytes(lf.size)})`,
            content: lf.textContent,
            readOnly: true,
          });
          if (check.allowed && check.node) {
            onAddSource(check.node);
            onPulseNode(check.node.id);
            highlightNewNode(check.node.id);
            attachedFiles += 1;
            if (lf.textContent) totalReadable += 1;
          }
        } else {
          const res = buildFolderNodeFromEntries('File trascinati', looseFiles, { readOnly });
          if (onUpsertSource) onUpsertSource(res.node);
          else onAddSource(res.node);
          onPulseNode(res.node.id);
          highlightNewNode(res.node.id);
          setExpandedIds((prev) => new Set(prev).add(res.node.id));
          attachedFolders += 1;
          totalReadable += res.readCount;
        }
      }

      if (attachedFolders === 0 && attachedFiles === 0) {
        setFeedback({ type: 'error', text: 'Nessuna cartella o file leggibile trovato nel trascinamento.' });
      } else {
        setFeedback({
          type: 'ok',
          text: `Acquisiti ${attachedFolders > 0 ? `${attachedFolders} cartelle` : `${attachedFiles} file`} (${totalReadable} file di testo letti).`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Errore durante la lettura delle cartelle trascinate.' });
    } finally {
      setIsReading(false);
    }
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section
      id="sources-window"
      aria-label="Fonti autorizzate della rete neurale"
      onMouseDown={onMouseDown}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className={`absolute flex flex-col rounded-2xl bg-white border shadow-[0_14px_45px_rgba(15,23,42,0.12)] overflow-hidden pointer-events-auto transition-colors ${
        isDragging ? 'border-sky-500 ring-2 ring-sky-200' : 'border-slate-200'
      }`}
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
        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-slate-900">
          <Network size={14} className="text-sky-600" />
          <span>FONTI COLLEGATE ({sources.filter((s) => s.enabled).length}/{MAX_BRAIN_NODES})</span>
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
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar text-xs bg-white relative">
        {/* Real PC Folder Import / Drag & Drop Zone */}
        <div
          className={`rounded-xl border-2 border-dashed p-3 transition-colors space-y-2 ${
            isDragging
              ? 'border-sky-500 bg-sky-50/90'
              : 'border-sky-200 bg-sky-50/40 hover:border-sky-300'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <FolderInput size={14} className="text-sky-600 shrink-0" />
                <span>Collega cartelle reali dal PC</span>
              </div>
              <p className="text-[10px] text-slate-600 leading-snug">
                Trascina qui le tue cartelle da Esplora File oppure selezionale: J.A.R.V.I.S legge i file di testo (TXT, MD, CSV, JSON, codice) e indicizza l&apos;intero elenco file.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isReading}
              onClick={() => void handlePickFolder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer shadow-sm"
            >
              <FolderOpen size={13} />
              <span>{isReading ? 'Lettura in corso…' : 'Collega cartella PC'}</span>
            </button>
            <button
              type="button"
              disabled={isReading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-700 text-[10px] font-bold cursor-pointer"
            >
              <Upload size={11} />
              Carica file
            </button>
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[10px] font-semibold cursor-pointer ml-auto"
            >
              <Plus size={11} />
              {showManualForm ? 'Chiudi manuale' : 'Manuale'}
            </button>
          </div>

          {/* Hidden inputs */}
          <input
            ref={folderInputRef}
            type="file"
            multiple
            // eslint-disable-next-line react/no-unknown-property
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            onChange={(e) => void handleFolderInputChange(e)}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.json,.csv,.tsv,.xml,.yaml,.yml,.ts,.tsx,.js,.py,.sql,.html,.log,.ini,.cfg,.rtf"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </div>

        {/* Optional Manual Form */}
        {showManualForm && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="text-[10px] tracking-[0.14em] text-slate-600 font-bold">
              AGGIUNGI RIFERIMENTO MANUALE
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
                  placeholder="es. GESTIONE DENARO"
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
              <span className="text-[10px] text-slate-500">Nota / Contenuto sintetico</span>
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
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[10px] border ${
              feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {feedback.type === 'error' && <ShieldAlert size={12} className="shrink-0 mt-0.5" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* File Preview Modal/Drawer inside window */}
        {previewFile && (
          <div className="rounded-xl border border-sky-200 bg-slate-50 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-sky-800 truncate">
                  {previewFile.sourceName} / {previewFile.file.path}
                </div>
                <div className="text-[9px] text-slate-500">
                  {formatBytes(previewFile.file.size)}
                  {previewFile.file.truncated ? ' • estratto troncato' : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Chiudi anteprima file"
              >
                <X size={12} />
              </button>
            </div>
            {previewFile.file.status === 'read' ? (
              <pre className="max-h-36 overflow-auto rounded-lg bg-white border border-slate-200 p-2 text-[10px] text-slate-800 whitespace-pre-wrap break-words font-mono">
                {previewFile.file.content || '(file vuoto)'}
              </pre>
            ) : (
              <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                {previewFile.file.reason || 'Contenuto non leggibile come testo.'}
              </p>
            )}
          </div>
        )}

        {/* Connected Nodes List */}
        <div className="space-y-1.5">
          {sources.map((src) => {
            const isSelected = selectedSourceId === src.id;
            const isFresh = justAddedId === src.id;
            const meta = CATEGORY_META[src.category];
            const files = Array.isArray(src.files) ? src.files : [];
            const readableCount = files.filter((f) => f.status === 'read').length;
            const isExpanded = expandedIds.has(src.id);

            return (
              <div
                key={src.id}
                className={`rounded-xl border p-2.5 transition-colors ${
                  isFresh ? 'animate-node-pop border-sky-500 bg-sky-50' : ''
                } ${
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
                    className="flex items-start gap-2 text-left min-w-0 cursor-pointer flex-1"
                  >
                    <CategoryIcon category={src.category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{src.name}</span>
                        <span className={`px-1.5 py-0 rounded border text-[9px] font-bold ${meta.color}`}>
                          {meta.label}
                        </span>
                        {files.length > 0 && (
                          <span className="px-1.5 py-0 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[9px] font-bold">
                            {readableCount}/{files.length} letti
                          </span>
                        )}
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
                    {files.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshFolder(src)}
                        title="Ri-leggi cartella dal disco"
                        aria-label={`Ri-leggi ${src.name}`}
                        className="p-1 rounded border border-slate-200 text-slate-500 hover:text-sky-700 hover:border-sky-300 cursor-pointer"
                      >
                        <RefreshCw size={11} />
                      </button>
                    )}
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

                {/* Expandable Folder File Tree */}
                {files.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(src.id)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <span>Esplora file letti ({files.length})</span>
                    </button>

                    {isExpanded && (
                      <div className="mt-1.5 max-h-36 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                        {files.map((file) => {
                          const badgeClass =
                            file.status === 'read'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : file.status === 'blocked'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200';
                          const badgeText =
                            file.status === 'read'
                              ? 'LETTO'
                              : file.status === 'blocked'
                                ? 'BLOCCATO'
                                : file.status === 'too_large'
                                  ? 'GRANDE'
                                  : 'NOME';

                          return (
                            <button
                              key={file.path}
                              type="button"
                              onClick={() => setPreviewFile({ sourceName: src.name, file })}
                              className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200/70 text-left cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {file.status === 'read' ? (
                                  <FileCode2 size={11} className="text-emerald-600 shrink-0" />
                                ) : (
                                  <FileText size={11} className="text-slate-400 shrink-0" />
                                )}
                                <span className="text-[10px] text-slate-800 truncate">{file.path}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[9px] text-slate-400 tabular-nums">
                                  {formatBytes(file.size)}
                                </span>
                                <span className={`px-1 py-0 rounded border text-[8px] font-bold ${badgeClass}`}>
                                  {badgeText}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Honest guardrail note */}
        <p className="text-[10px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2">
          I file di testo nelle cartelle collegate vengono letti realmente dal browser e inviati al cervello di J.A.R.V.I.S. Guardrail <span className="text-amber-700 font-bold">HANDS_OFF</span> attivi: <span className="font-mono">.env</span>, chiavi private e archivi password vengono bloccati automaticamente.
        </p>
      </div>
    </section>
  );
}
