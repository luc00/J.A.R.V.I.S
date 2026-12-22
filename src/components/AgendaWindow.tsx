import { useState, type MouseEvent } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Clock, Plus, Trash2, X } from 'lucide-react';
import {
  formatAppointmentBriefing,
  getNextAppointment,
  hasAppointmentConflict,
  sortAppointments,
  type Appointment,
} from '../features/jarvis_abilities/businessLogic';
import type { Position } from '../types/ada';

interface AgendaWindowProps {
  appointments: Appointment[];
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onAddAppointment: (apt: Omit<Appointment, 'id' | 'createdAt' | 'status'>) => void;
  onToggleStatus: (id: string) => void;
  onDeleteAppointment: (id: string) => void;
}

function defaultToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function AgendaWindow({
  appointments,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onAddAppointment,
  onToggleStatus,
  onDeleteAppointment,
}: AgendaWindowProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultToday);
  const [time, setTime] = useState('11:00');
  const [durationMin, setDurationMin] = useState(30);
  const [notes, setNotes] = useState('');
  const [warning, setWarning] = useState<string | null>(null);

  const sorted = sortAppointments(appointments);
  const nextApt = getNextAppointment(appointments);

  const handleAdd = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || !date || !time) {
      setWarning('Inserisci titolo, data e ora per prenotare.');
      return;
    }
    const conflict = hasAppointmentConflict({ date, time, durationMin }, appointments);
    onAddAppointment({
      title: cleanTitle,
      date,
      time,
      durationMin: Math.max(5, Number(durationMin) || 30),
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setNotes('');
    setWarning(
      conflict
        ? `Attenzione: sovrapposizione rilevata con "${conflict.title}" (${conflict.time}).`
        : null
    );
  };

  return (
    <section
      id="agenda-window"
      aria-label="Agenda e appuntamenti"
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
          <Calendar size={14} className="text-emerald-600" />
          <span>AGENDA & APPUNTAMENTI</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi Agenda"
          className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar text-xs bg-white">
        {/* Next briefing banner */}
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 flex items-start gap-2">
          <Clock size={14} className="text-sky-600 mt-0.5 shrink-0" />
          <p className="text-slate-800 leading-snug">{formatAppointmentBriefing(nextApt)}</p>
        </div>

        {/* Add appointment form */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="text-[10px] tracking-[0.14em] text-sky-700 font-bold">PRENOTA NUOVO</div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titolo appuntamento (es. Call cliente)"
            aria-label="Titolo appuntamento"
            className="w-full rounded bg-white border border-slate-200 focus:border-sky-500 px-2.5 py-1.5 text-slate-900 outline-none"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Data appuntamento"
              className="rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1 text-slate-900 outline-none text-[11px]"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Ora appuntamento"
              className="rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1 text-slate-900 outline-none text-[11px]"
            />
            <input
              type="number"
              min={5}
              max={480}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              aria-label="Durata in minuti"
              className="rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1 text-slate-900 outline-none text-[11px]"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Note opzionali"
              aria-label="Note appuntamento"
              className="flex-1 rounded bg-white border border-slate-200 focus:border-sky-500 px-2 py-1 text-slate-900 outline-none"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-[10px] tracking-wider cursor-pointer"
            >
              <Plus size={12} /> Prenota
            </button>
          </div>
          {warning && (
            <div className="flex items-center gap-1.5 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              <AlertTriangle size={12} className="shrink-0" />
              <span>{warning}</span>
            </div>
          )}
        </div>

        {/* List */}
        <div className="space-y-1.5">
          {sorted.length === 0 ? (
            <p className="text-slate-400 text-center py-4">Nessun appuntamento registrato.</p>
          ) : (
            sorted.map((apt) => {
              const conflict =
                apt.status === 'scheduled' ? hasAppointmentConflict(apt, appointments) : null;
              return (
                <div
                  key={apt.id}
                  className={`rounded-lg border p-2.5 flex items-start justify-between gap-2 ${
                    apt.status === 'done'
                      ? 'border-slate-100 bg-slate-50 opacity-65'
                      : conflict
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`font-bold ${apt.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {apt.title}
                      </span>
                      {conflict && (
                        <span className="text-[9px] px-1.5 rounded border border-amber-300 bg-amber-100 text-amber-800 font-bold">
                          CONFLITTO
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-sky-700 mt-0.5">
                      {apt.date} • {apt.time} ({apt.durationMin} min)
                    </p>
                    {apt.notes && <p className="text-[10px] text-slate-500 mt-0.5">{apt.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(apt.id)}
                      aria-label={apt.status === 'done' ? 'Segna come programmato' : 'Segna come completato'}
                      className={`p-1 rounded cursor-pointer ${
                        apt.status === 'done'
                          ? 'text-emerald-600 bg-emerald-50'
                          : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100'
                      }`}
                    >
                      <CheckCircle2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAppointment(apt.id)}
                      aria-label={`Elimina ${apt.title}`}
                      className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <p className="text-[10px] text-slate-500 border-t border-slate-100 pt-2">
          Agenda locale salvata nel browser. Sincronizzazione con Google Calendar non ancora collegata.
        </p>
      </div>
    </section>
  );
}
