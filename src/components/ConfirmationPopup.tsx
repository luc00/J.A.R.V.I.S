import { ShieldAlert } from 'lucide-react';
import type { ConfirmationRequest } from '../types/ada';

interface ConfirmationPopupProps {
  request: ConfirmationRequest | null;
  onConfirm: () => void;
  onDeny: () => void;
}

export default function ConfirmationPopup({ request, onConfirm, onDeny }: ConfirmationPopupProps) {
  if (!request) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ada-confirm-title"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-white/80 p-4 animate-fade-in"
    >
      <div className="relative w-full max-w-lg p-7 bg-white border border-slate-200 rounded-3xl shadow-[0_24px_65px_rgba(15,23,42,0.16)] overflow-hidden">
        <div className="flex items-center gap-4 mb-5 relative z-10">
          <div className="p-3 rounded-full bg-sky-50 border border-sky-200 text-sky-700">
            <ShieldAlert size={24} />
          </div>
          <div>
            <h2 id="ada-confirm-title" className="text-xl font-bold text-slate-900 tracking-wider font-mono">
              AUTHORIZATION REQUIRED
            </h2>
            <p className="text-xs text-sky-700 font-mono tracking-widest uppercase">
              AI Logic Core Request
            </p>
          </div>
        </div>

        <div className="mb-7 space-y-4 relative z-10">
          <p className="text-slate-600 leading-relaxed text-sm">
            The system is requesting permission to execute an autonomous function. Please review the parameters below.
          </p>
          <div className="space-y-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-200 flex justify-between items-center">
                <span className="text-xs text-slate-700 font-bold uppercase tracking-wider">Function</span>
                <span className="text-xs text-slate-500 font-mono">system.call</span>
              </div>
              <div className="p-3.5 text-slate-900 font-mono text-base font-bold">{request.tool}</div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-200 flex justify-between items-center">
                <span className="text-xs text-slate-700 font-bold uppercase tracking-wider">Parameters</span>
                <span className="text-xs text-slate-500 font-mono">json.payload</span>
              </div>
              <pre className="p-3.5 bg-white text-xs text-slate-700 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-40">
                {JSON.stringify(request.args, null, 2)}
              </pre>
            </div>
          </div>
        </div>

        <div className="flex gap-3 relative z-10">
          <button
            type="button"
            onClick={onDeny}
            className="flex-1 px-4 py-3 rounded-xl border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 transition-all font-bold tracking-wider uppercase text-xs cursor-pointer"
          >
            Deny Request
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 px-4 py-3 rounded-xl bg-sky-600 text-white hover:bg-sky-700 transition-all font-bold tracking-wider uppercase text-xs cursor-pointer"
          >
            Authorize Execution
          </button>
        </div>
      </div>
    </div>
  );
}
