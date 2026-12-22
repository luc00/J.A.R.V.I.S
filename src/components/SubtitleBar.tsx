import { Subtitles, Volume2, VolumeX, X } from 'lucide-react';

interface SubtitleBarProps {
  visible: boolean;
  userText: string;
  adaText: string;
  isListening: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  ttsEnabled: boolean;
  onToggleTts: () => void;
  onClose: () => void;
  bottomPx: number;
}

export default function SubtitleBar({
  visible,
  userText,
  adaText,
  isListening,
  isSpeaking,
  isThinking,
  ttsEnabled,
  onToggleTts,
  onClose,
  bottomPx,
}: SubtitleBarProps) {
  if (!visible) return null;

  const statusLabel = isThinking
    ? 'ELABORAZIONE'
    : isSpeaking
      ? 'J.A.R.V.I.S PARLA'
      : isListening
        ? 'ASCOLTO'
        : 'SOTTOTITOLI LIVE';

  return (
    <div
      id="subtitles-bar"
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 z-[19] w-[min(640px,calc(100vw-24px))] px-3.5 py-2 rounded-xl bg-white/95 border border-slate-200 shadow-[0_6px_24px_rgba(15,23,42,0.07)] transition-all"
      style={{ bottom: bottomPx }}
    >
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <div className="flex items-center gap-1.5 text-[10px] tracking-[0.16em] text-sky-700 font-bold">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isThinking
                ? 'bg-amber-500'
                : isSpeaking
                  ? 'bg-sky-500'
                  : isListening
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
            }`}
          />
          <Subtitles size={11} />
          <span>{statusLabel}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTts}
            aria-label={ttsEnabled ? 'Disattiva voce sintetica risposte' : 'Attiva voce sintetica risposte'}
            aria-pressed={ttsEnabled}
            title={ttsEnabled ? 'Voce risposte chat attiva' : 'Attiva lettura vocale risposte chat'}
            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              ttsEnabled
                ? 'border-sky-300 bg-sky-50 text-sky-700'
                : 'border-slate-200 bg-white text-slate-500 hover:text-sky-700 hover:border-sky-200'
            }`}
          >
            {ttsEnabled ? <Volume2 size={11} /> : <VolumeX size={11} />}
            <span className="hidden sm:inline">{ttsEnabled ? 'VOCE ON' : 'VOCE OFF'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Nascondi sottotitoli"
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="space-y-0.5 text-xs leading-snug">
        {userText && (
          <p className="text-slate-600 truncate">
            <span className="text-teal-700 font-bold">TU:</span>{' '}
            {userText}
          </p>
        )}
        <p className="text-slate-900 font-medium line-clamp-2">
          <span className="text-sky-700 font-bold">J.A.R.V.I.S:</span>{' '}
          {adaText || 'In attesa del tuo comando vocale o testuale.'}
        </p>
      </div>
    </div>
  );
}
