import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ExternalLink, Globe, Loader2, Search, X } from 'lucide-react';
import type { BrowserState, Position } from '../types/ada';

interface BrowserWindowProps {
  state: BrowserState;
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onSubmitPrompt: (prompt: string) => void;
}

export default function BrowserWindow({
  state,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onSubmitPrompt,
}: BrowserWindowProps) {
  const [input, setInput] = useState('');
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.logs]);

  const handleSend = () => {
    const clean = input.trim();
    if (!clean || state.loading) return;
    onSubmitPrompt(clean);
    setInput('');
  };

  return (
    <section
      id="browser"
      aria-label="Web Agent Browser Window"
      onMouseDown={onMouseDown}
      className="absolute flex flex-col bg-white border border-slate-200 shadow-[0_14px_45px_rgba(15,23,42,0.12)] overflow-hidden rounded-2xl pointer-events-auto max-w-[calc(100vw-20px)] max-h-[calc(100vh-90px)]"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        width,
        height,
        zIndex,
      }}
    >
      {/* Drag Header */}
      <div
        data-drag-handle
        className="h-9 bg-slate-50 border-b border-slate-200 flex items-center justify-between px-3 shrink-0 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2 text-slate-900 text-xs font-mono tracking-wider font-bold">
          <Globe size={14} className="text-blue-600" />
          <span>WEB_AGENT_VIEW</span>
          <span className="text-[10px] text-blue-600 font-normal">GOOGLE GROUNDING</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Web Agent window"
          className="hover:bg-red-50 text-slate-500 hover:text-red-600 p-1 rounded transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 bg-white custom-scrollbar min-h-0">
        {state.loading && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-blue-600 text-xs">
            <Loader2 size={24} className="animate-spin" />
            <span className="tracking-widest uppercase">Executing live grounded search...</span>
          </div>
        )}

        {!state.loading && state.error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
            {state.error}
          </div>
        )}

        {!state.loading && !state.error && !state.summary && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-2 text-slate-500 px-6">
            <Search size={28} className="text-blue-400" />
            <p className="text-xs tracking-wide text-slate-700">
              Enter a research task below to browse live web sources with citations.
            </p>
            <p className="text-[11px] text-slate-400">
              Example: &ldquo;Best PLA+ filament settings for Creality K1&rdquo;
            </p>
          </div>
        )}

        {!state.loading && state.summary && (
          <div className="space-y-4">
            {state.query && (
              <div className="text-[11px] text-blue-700 border-b border-slate-200 pb-2">
                QUERY: <span className="text-slate-900 font-bold">{state.query}</span>
              </div>
            )}
            <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
              {state.summary}
            </div>
            {state.sources.length > 0 && (
              <div className="pt-3 border-t border-slate-200">
                <div className="text-[10px] font-bold tracking-widest uppercase text-sky-700 mb-2">
                  Verified Sources ({state.sources.length})
                </div>
                <div className="flex flex-col gap-1.5">
                  {state.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-blue-50 border border-blue-200 hover:border-blue-400 text-blue-800 text-[11px] transition-colors"
                    >
                      <span className="truncate">{src.title || src.url}</span>
                      <ExternalLink size={12} className="shrink-0 opacity-70" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Command Input Bar */}
      <form
        className="h-10 bg-slate-50 border-t border-slate-200 flex items-center px-3 gap-2 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <span className="text-sky-600 font-mono text-xs">&gt;</span>
        <label htmlFor="web-agent-input" className="sr-only">
          Web Agent Command
        </label>
        <input
          id="web-agent-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter command for Web Agent..."
          className="flex-1 bg-transparent border-none outline-none text-slate-900 text-xs font-mono placeholder-slate-400"
        />
        <button
          type="submit"
          disabled={state.loading || !input.trim()}
          className="text-[11px] font-bold px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 cursor-pointer"
        >
          RUN
        </button>
      </form>

      {/* Logs Terminal */}
      <div className="h-20 bg-slate-50 border-t border-slate-200 p-2 font-mono text-[10px] overflow-y-auto text-emerald-700 shrink-0 custom-scrollbar">
        {state.logs.length === 0 ? (
          <div className="text-slate-400">[SYSTEM] Web Agent idle.</div>
        ) : (
          state.logs.map((log, i) => (
            <div key={i} className="mb-1 border-l-2 border-sky-400 pl-1.5 break-words">
              {log}
            </div>
          ))
        )}
        <div ref={logsEndRef} />
      </div>
    </section>
  );
}
