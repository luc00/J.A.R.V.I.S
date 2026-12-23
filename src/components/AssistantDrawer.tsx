import { useEffect, useRef } from 'react';
import {
  ChevronRight,
  MessageSquareText,
  Send,
  Sparkles,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage } from '../types/ada';

interface AssistantDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  inputValue: string;
  setInputValue: (val: string) => void;
  onSend: () => void;
  isBusy: boolean;
  subtitlesEnabled: boolean;
  onToggleSubtitles: () => void;
  userSubtitle: string;
  adaSubtitle: string;
  isListening: boolean;
  isSpeaking: boolean;
  ttsEnabled: boolean;
  onToggleTts: () => void;
  onToggleOpen: () => void;
  missingInfoCount?: number;
  nextMissingQuestion?: string | null;
  onOpenKnowledge?: () => void;
}

export default function AssistantDrawer({
  open,
  messages,
  inputValue,
  setInputValue,
  onSend,
  isBusy,
  subtitlesEnabled,
  onToggleSubtitles,
  userSubtitle,
  adaSubtitle,
  isListening,
  isSpeaking,
  ttsEnabled,
  onToggleTts,
  onToggleOpen,
  missingInfoCount = 0,
  nextMissingQuestion = null,
  onOpenKnowledge,
}: AssistantDrawerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  const statusText = isSpeaking
    ? 'Sta parlando'
    : isBusy
      ? 'Elaborazione'
      : isListening
        ? 'In ascolto'
        : 'Pronto';

  const isLiveActive = isListening || isSpeaking || isBusy;

  return (
    <>
      {/* Collapsible right-side drawer */}
      <aside
        id="assistant-drawer"
        aria-label="Chat e sottotitoli J.A.R.V.I.S"
        aria-hidden={!open}
        className={`fixed top-[53px] bottom-0 right-0 z-[70] w-[min(390px,calc(100vw-16px))] flex flex-col bg-white border-l border-slate-200 shadow-[-12px_0_40px_rgba(15,23,42,0.08)] transition-transform duration-200 ease-out ${
          open ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquareText size={16} className="text-sky-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-[0.12em] text-slate-900 whitespace-nowrap">
                CHAT &amp; SOTTOTITOLI
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                {isLiveActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                )}
                <span className="truncate">{statusText}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTts}
              aria-label={ttsEnabled ? 'Disattiva voce sintetica' : 'Attiva voce sintetica'}
              aria-pressed={ttsEnabled}
              title={ttsEnabled ? 'Voce sintetica attiva' : 'Attiva voce sintetica'}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                ttsEnabled
                  ? 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {ttsEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
              <span>{ttsEnabled ? 'Voce ON' : 'Voce OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSubtitles}
              aria-label={subtitlesEnabled ? 'Nascondi riquadro sottotitoli' : 'Mostra riquadro sottotitoli'}
              aria-pressed={subtitlesEnabled}
              title={subtitlesEnabled ? 'Nascondi sottotitoli live' : 'Mostra sottotitoli live'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                subtitlesEnabled
                  ? 'border-sky-300 bg-sky-50 text-sky-700'
                  : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Subtitles size={14} />
            </button>
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Chiudi barra laterale"
              title="Nascondi pannello"
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Subtle automatic missing-info strip */}
        {missingInfoCount > 0 && onOpenKnowledge && (
          <div className="px-4 py-2 border-b border-amber-100 bg-amber-50/70 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-start gap-1.5 min-w-0">
              <Sparkles size={13} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-amber-900">
                  Mi mancano {missingInfoCount} info su di te
                </div>
                {nextMissingQuestion && (
                  <p className="text-[10px] text-amber-800/85 truncate">{nextMissingQuestion}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenKnowledge}
              className="px-2 py-1 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-[10px] font-semibold text-amber-900 shrink-0 cursor-pointer transition-colors"
            >
              Completa
            </button>
          </div>
        )}

        {/* Live Subtitles Strip inside drawer */}
        {subtitlesEnabled && (userSubtitle || adaSubtitle) && (
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 space-y-1.5 shrink-0">
            <div className="text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
              Sottotitoli live
            </div>
            {userSubtitle && (
              <p className="text-xs text-slate-700 leading-snug">
                <span className="font-bold text-emerald-700">Tu: </span>
                {userSubtitle}
              </p>
            )}
            {adaSubtitle && (
              <p className="text-xs text-slate-900 leading-snug">
                <span className="font-bold text-sky-700">J.A.R.V.I.S: </span>
                {adaSubtitle}
              </p>
            )}
          </div>
        )}

        {/* Messages History */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-white custom-scrollbar"
        >
          {messages.map((msg) => {
            const isUser = msg.sender === 'USER';
            const isSystem = msg.sender === 'SYSTEM';
            return (
              <div
                key={msg.id}
                className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  msg.error
                    ? 'border-red-200 bg-red-50/70 text-red-900'
                    : isUser
                      ? 'border-emerald-200 bg-emerald-50/60 text-slate-900 ml-4'
                      : isSystem
                        ? 'border-slate-200 bg-slate-50 text-slate-600'
                        : 'border-slate-200 bg-white text-slate-900 mr-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1 text-[10px]">
                  <span
                    className={`font-bold tracking-[0.08em] ${
                      msg.error
                        ? 'text-red-700'
                        : isUser
                          ? 'text-emerald-700'
                          : isSystem
                            ? 'text-slate-500'
                            : 'text-sky-700'
                    }`}
                  >
                    {isUser ? 'Tu' : isSystem ? 'Sistema' : 'J.A.R.V.I.S'}
                    {msg.toolCall ? ` · ${msg.toolCall}` : ''}
                  </span>
                  <span className="text-slate-400 tabular-nums shrink-0">{msg.time}</span>
                </div>
                <div className="whitespace-pre-wrap break-words">{msg.text}</div>
              </div>
            );
          })}
          {isBusy && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-800 mr-2 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse shrink-0" />
              <span>Sto capendo la richiesta ed eseguendo…</span>
            </div>
          )}
        </div>

        {/* Input Composer */}
        <div className="p-3 border-t border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2">
            <label htmlFor="assistant-drawer-input" className="sr-only">
              Scrivi un comando a J.A.R.V.I.S
            </label>
            <input
              ref={inputRef}
              id="assistant-drawer-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              placeholder="Scrivi un comando a J.A.R.V.I.S..."
              className="flex-1 rounded-xl bg-slate-50 border border-slate-200 focus:border-sky-500 focus:bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
            />
            <button
              type="button"
              onClick={onSend}
              disabled={!inputValue.trim() || isBusy}
              aria-label="Invia comando"
              className="inline-flex items-center justify-center p-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 text-white transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
