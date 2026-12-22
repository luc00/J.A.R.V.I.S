import { useEffect, useState } from 'react';
import { Power, Save } from 'lucide-react';

interface MemoryPromptProps {
  isOpen: boolean;
  onConfirm: (filename: string) => void;
  onDeny: () => void;
  onCancel: () => void;
}

export default function MemoryPrompt({ isOpen, onConfirm, onDeny, onCancel }: MemoryPromptProps) {
  const [filename, setFilename] = useState('');

  useEffect(() => {
    if (isOpen) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      setFilename(`memory_${timestamp}`);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ada-memory-title"
      className="fixed inset-0 z-[210] flex items-center justify-center bg-white/80 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full shadow-[0_24px_65px_rgba(15,23,42,0.16)] text-center relative overflow-hidden">
        <Save className="w-12 h-12 text-sky-600 mx-auto mb-4 relative z-10" />
        <h2 id="ada-memory-title" className="text-2xl font-bold text-slate-900 mb-2 tracking-wider relative z-10">
          SAVE MEMORY?
        </h2>
        <p className="text-slate-600 mb-6 text-sm relative z-10">
          Do you want to save this conversation to Long Term Memory?
        </p>

        <div className="mb-6 relative z-10 text-left">
          <label htmlFor="memory-filename" className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 pl-1">
            Memory Name
          </label>
          <div className="relative">
            <input
              id="memory-filename"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 pr-12 text-slate-900 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-200 font-mono text-sm"
              placeholder="Enter filename..."
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
              .txt
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 relative z-10">
          <button
            type="button"
            onClick={() => onConfirm(filename.trim() || 'ada_memory')}
            className="w-full bg-sky-600 hover:bg-sky-700 text-white py-3 rounded-lg transition-all font-bold tracking-widest flex items-center justify-center gap-2 text-xs cursor-pointer"
          >
            <Save size={16} />
            SAVE &amp; DOWNLOAD .TXT
          </button>
          <button
            type="button"
            onClick={onDeny}
            className="w-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-3 rounded-lg transition-all font-bold tracking-widest flex items-center justify-center gap-2 text-xs cursor-pointer"
          >
            <Power size={16} />
            RESET SESSION
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full mt-1 text-slate-500 hover:text-slate-900 text-xs tracking-widest uppercase transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
