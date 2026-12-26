import { useState, type MouseEvent } from 'react';
import { BarChart3, CheckSquare, PhoneCall, Plus, Square, Trash2, X } from 'lucide-react';
import type {
  BusinessTask,
  ExecutiveReport,
  PhoneCallEvent,
  TaskPriority,
} from '../features/jarvis_abilities/businessLogic';
import { isValidE164, normalizePhoneNumber } from '../utils/phoneBridge';
import type { Position } from '../types/ada';

export interface PhoneBridgeStatus {
  checking: boolean;
  configured: boolean;
  fromNumberMasked: string | null;
}

export interface PhoneCallFeedback {
  tone: 'ok' | 'info' | 'error';
  message: string;
}

interface ReportWindowProps {
  report: ExecutiveReport;
  tasks: BusinessTask[];
  callLogs: PhoneCallEvent[];
  phoneNumber: string;
  phoneBridgeStatus: PhoneBridgeStatus;
  phoneCallFeedback: PhoneCallFeedback | null;
  isCalling: boolean;
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onChangePhoneNumber: (value: string) => void;
  onTestCall: () => void;
  onAddTask: (title: string, priority: TaskPriority) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: 'border-amber-300 bg-amber-50 text-amber-800',
  medium: 'border-sky-200 bg-sky-50 text-sky-700',
  low: 'border-slate-200 bg-slate-100 text-slate-600',
};

export default function ReportWindow({
  report,
  tasks,
  callLogs,
  phoneNumber,
  phoneBridgeStatus,
  phoneCallFeedback,
  isCalling,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onChangePhoneNumber,
  onTestCall,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: ReportWindowProps) {
  const normalizedPhone = normalizePhoneNumber(phoneNumber);
  const phoneValid = normalizedPhone.length === 0 || isValidE164(normalizedPhone);
  const [taskTitle, setTaskTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');

  const handleCreateTask = () => {
    const clean = taskTitle.trim();
    if (!clean) return;
    onAddTask(clean, priority);
    setTaskTitle('');
  };

  return (
    <section
      id="reports-window"
      aria-label="Resoconti e controllo telefonico"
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
      <div
        data-drag-handle
        className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-slate-900">
          <BarChart3 size={14} className="text-amber-600" />
          <span>RESOCONTI & ESCALATION</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi Resoconti"
          className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar text-xs bg-white">
        {/* KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
            <div className="text-[9px] text-sky-700 tracking-wider font-bold">NODI ATTIVI</div>
            <div className="text-lg font-bold text-slate-900">
              {report.sources.active}/{report.sources.total}
            </div>
            <div className="text-[9px] text-amber-700">{report.sources.readOnly} sola lettura</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
            <div className="text-[9px] text-emerald-700 tracking-wider font-bold">ATTIVITÀ</div>
            <div className="text-lg font-bold text-slate-900">{report.tasks.completionPercent}%</div>
            <div className="text-[9px] text-slate-600">{report.tasks.open} aperte</div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5">
            <div className="text-[9px] text-blue-700 tracking-wider font-bold">AGENDA</div>
            <div className="text-lg font-bold text-slate-900">{report.appointments.totalScheduled}</div>
            <div className="text-[9px] text-amber-700">
              {report.appointments.conflictsCount} conflitti
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[9px] text-slate-600 tracking-wider font-bold">HARDWARE</div>
            <div className="text-lg font-bold text-slate-900">
              {report.hardware.printersPrinting}/{report.hardware.printersTotal}
            </div>
            <div className="text-[9px] text-amber-700">
              Luci {report.hardware.lightsOn}/{report.hardware.lightsTotal}
            </div>
          </div>
        </div>

        {/* Next briefing readout */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-800">
          {report.appointments.nextBriefing}
        </div>

        {/* Business Tasks */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
          <div className="text-[10px] tracking-[0.14em] text-sky-700 font-bold">AZIONI & OBIETTIVI</div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateTask();
              }}
              placeholder="Nuova attività business..."
              aria-label="Nuova attività business"
              className="flex-1 rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1 text-slate-900 outline-none"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              aria-label="Priorità attività"
              className="rounded bg-white border border-slate-200 px-1.5 py-1 text-slate-900 outline-none text-[10px]"
            >
              <option value="high">Alta</option>
              <option value="medium">Media</option>
              <option value="low">Bassa</option>
            </select>
            <button
              type="button"
              onClick={handleCreateTask}
              aria-label="Aggiungi attività"
              className="p-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="space-y-1">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between gap-2 rounded px-2 py-1.5 bg-white border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                >
                  {task.done ? (
                    <CheckSquare size={13} className="text-emerald-600 shrink-0" />
                  ) : (
                    <Square size={13} className="text-sky-600 shrink-0" />
                  )}
                  <span className={`truncate ${task.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                    {task.title}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`text-[9px] px-1.5 rounded border font-bold ${PRIORITY_BADGE[task.priority]}`}>
                    {task.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Elimina attività ${task.title}`}
                    className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Phone Escalation Panel */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.14em] text-amber-800 font-bold">
              <PhoneCall size={12} /> ESCALATION TELEFONICA
            </span>
            <span
              className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                phoneBridgeStatus.configured
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-amber-300 bg-white text-amber-700'
              }`}
            >
              {phoneBridgeStatus.checking
                ? 'Verifica bridge...'
                : phoneBridgeStatus.configured
                  ? 'Twilio attivo'
                  : 'Alert in-app • Twilio non attivo'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => onChangePhoneNumber(e.target.value)}
              placeholder="+390000000000"
              aria-label="Numero di telefono per chiamate urgenti"
              className={`flex-1 rounded bg-white border px-2.5 py-1.5 text-slate-900 outline-none ${
                phoneValid ? 'border-amber-300 focus:border-amber-500' : 'border-red-400 focus:border-red-500'
              }`}
            />
            <button
              type="button"
              disabled={isCalling || !normalizedPhone || !phoneValid}
              onClick={onTestCall}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 disabled:bg-amber-300 disabled:cursor-not-allowed text-white font-bold text-[10px] cursor-pointer whitespace-nowrap"
            >
              <PhoneCall size={11} /> {isCalling ? 'Chiamata...' : 'Test Chiamata'}
            </button>
          </div>
          {!phoneValid && (
            <p className="text-[10px] text-red-700">
              Inserisci un numero in formato internazionale (es. +390000000000).
            </p>
          )}
          {phoneCallFeedback && (
            <div
              className={`rounded-lg border px-2.5 py-1.5 text-[10px] leading-snug ${
                phoneCallFeedback.tone === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : phoneCallFeedback.tone === 'error'
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-sky-200 bg-sky-50 text-sky-900'
              }`}
            >
              {phoneCallFeedback.message}
            </div>
          )}
          {callLogs.length > 0 && (
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {callLogs.slice(0, 4).map((c) => (
                <div key={c.id} className="text-[10px] text-slate-700 flex items-center justify-between gap-2">
                  <span className="truncate">
                    • {c.mode === 'twilio' ? '[Twilio] ' : ''}
                    {c.reason}
                  </span>
                  <span
                    className={`font-bold shrink-0 ${
                      c.status === 'queued' || c.status === 'answered'
                        ? 'text-emerald-700'
                        : c.status === 'failed' || c.status === 'declined'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="text-[10px] text-amber-900/75 leading-snug">
            {phoneBridgeStatus.configured
              ? `Bridge Twilio attivo${
                  phoneBridgeStatus.fromNumberMasked ? ` (${phoneBridgeStatus.fromNumberMasked})` : ''
                }. Le chiamate urgenti inviano una voce italiana reale al numero configurato.`
              : 'Numero salvato e pronto per le escalation. Finché TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_FROM_NUMBER non sono impostati in Settings → Secrets, J.A.R.V.I.S attiva l’alert vocale in-app.'}
          </p>
        </div>
      </div>
    </section>
  );
}
