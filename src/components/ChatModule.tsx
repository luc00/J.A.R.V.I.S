import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { ChevronDown, ChevronUp, Send } from 'lucide-react';
import type { ChatMessage, Position } from '../types/ada';

interface ChatModuleProps {
  messages: ChatMessage[];
  inputValue: string;
  setInputValue: (val: string) => void;
  onSend: () => void;
  isBusy: boolean;
  isModularMode: boolean;
  activeDragElement: string | null;
  position: Position;
  width: number;
  height: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  zIndex: number;
}

export default function ChatModule({
  messages,
  inputValue,
  setInputValue,
  onSend,
  isBusy,
  isModularMode,
  activeDragElement,
  position,
  width,
  height,
  onMouseDown,
  zIndex,
}: ChatModuleProps) {
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isBusy]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const displayHeight = expanded ? Math.max(height, 260) : height;

  return (
    <section
      id="chat"
      aria-label="J.A.R.V.I.S Command Console"
      onMouseDown={onMouseDown}
      className={`absolute flex flex-col px-3.5 py-2.5 transition-all duration-200 bg-white/95 border border-slate-200 shadow-[0_8px_30px_rgba(15,23,42,0.08)] rounded-2xl pointer-events-auto max-w-[calc(100vw-24px)] ${
        isModularMode
          ? activeDragElement === 'chat'
            ? 'ring-2 ring-emerald-500 cursor-grabbing'
            : 'ring-1 ring-amber-400 cursor-grab'
          : ''
      }`}
      style={{
        left: position.x,
        top: expanded ? position.y - (displayHeight - height) / 2 : position.y,
        transform: 'translate(-50%, -50%)',
        width,
        height: displayHeight,
        zIndex,
      }}
    >
      {isModularMode && (
        <div
          className={`absolute -top-6 left-0 text-xs font-bold tracking-widest ${
            activeDragElement === 'chat' ? 'text-emerald-600' : 'text-amber-600'
          }`}
        >
          CHAT MODULE
        </div>
      )}

      <div className="flex-1 overflow-y-auto scrollbar-hide relative z-10 flex flex-col gap-1.5 pr-1 pb-1 min-h-0">
        {messages.length === 0 && (
          <div className="text-xs text-slate-400 font-mono m-auto text-center">
            In attesa di comandi.
          </div>
        )}
        {messages.map((msg) => {
          const borderClass = msg.error
            ? 'border-red-400'
            : msg.sender === 'USER'
              ? 'border-sky-500'
              : msg.sender === 'SYSTEM'
                ? 'border-amber-400'
                : 'border-slate-300';

          const senderClass = msg.error
            ? 'text-red-600'
            : msg.sender === 'USER'
              ? 'text-sky-700'
              : msg.sender === 'SYSTEM'
                ? 'text-amber-700'
                : 'text-slate-800';

          return (
            <div key={msg.id} className={`text-xs border-l-2 pl-2.5 py-0.5 animate-fade-in ${borderClass}`}>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="text-slate-400 font-mono">[{msg.time}]</span>
                <span className={`font-bold tracking-wider ${senderClass}`}>
                  {msg.sender === 'ADA' ? 'J.A.R.V.I.S' : msg.sender}
                </span>
                {msg.toolCall && (
                  <span className="text-[9px] px-1.5 py-0.25 rounded bg-sky-50 border border-sky-200 text-sky-700 uppercase">
                    {msg.toolCall}
                  </span>
                )}
              </div>
              <div className={`mt-0.5 leading-snug break-words ${msg.error ? 'text-red-600' : 'text-slate-700 text-[12px]'}`}>
                {msg.text}
              </div>
            </div>
          );
        })}
        {isBusy && (
          <div className="text-[11px] text-sky-700 border-l-2 border-sky-400 pl-2.5 py-0.5 font-bold">
            ELABORAZIONE COMANDO...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        className="flex gap-1.5 relative z-10 mt-1.5 shrink-0 items-center"
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? 'Riduci console chat' : 'Espandi console chat'}
          title={expanded ? 'Riduci' : 'Espandi cronologia'}
          className="p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:text-sky-700 hover:border-sky-200 transition-colors cursor-pointer"
        >
          {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
        <label htmlFor="ada-command-input" className="sr-only">
          Command input
        </label>
        <input
          id="ada-command-input"
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Scrivi un comando a J.A.R.V.I.S..."
          className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-sky-500 focus:bg-white focus:ring-1 focus:ring-sky-200 transition-all placeholder-slate-400"
        />
        <button
          type="submit"
          disabled={isBusy || !inputValue.trim()}
          aria-label="Send command"
          className="px-3 py-1.5 rounded-lg border border-sky-600 bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center cursor-pointer"
        >
          <Send size={14} />
        </button>
      </form>
    </section>
  );
}
