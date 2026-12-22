/**
 * Pure business logic for A.D.A executive capabilities:
 * - Appointments CRUD helpers, conflict detection, next-event briefing
 * - Tasks tracking
 * - Phone call escalation records
 * - Executive summary report aggregation
 */

import type { BrainSourceCategory, BrainSourceNode } from './secondbrain';

export type AppointmentStatus = 'scheduled' | 'done' | 'cancelled';

export interface Appointment {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  durationMin: number;
  notes?: string;
  status: AppointmentStatus;
  createdAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high';

export interface BusinessTask {
  id: string;
  title: string;
  priority: TaskPriority;
  done: boolean;
  createdAt: string;
}

export type CallUrgency = 'normal' | 'urgent';
export type CallStatus = 'queued' | 'ringing' | 'answered' | 'declined' | 'failed' | 'logged';

export interface PhoneCallEvent {
  id: string;
  reason: string;
  urgency: CallUrgency;
  phoneNumber: string;
  status: CallStatus;
  timestamp: string;
  mode?: 'twilio' | 'in_app_fallback';
  providerSid?: string | null;
}

export interface ExecutiveReport {
  generatedAt: string;
  sources: {
    total: number;
    active: number;
    readOnly: number;
    byCategory: Record<BrainSourceCategory, number>;
  };
  tasks: {
    total: number;
    open: number;
    done: number;
    highPriorityOpen: number;
    completionPercent: number;
  };
  appointments: {
    totalScheduled: number;
    conflictsCount: number;
    nextBriefing: string;
  };
  calls: {
    total: number;
    urgentCount: number;
  };
  hardware: {
    printersTotal: number;
    printersPrinting: number;
    lightsOn: number;
    lightsTotal: number;
  };
}

function getTodayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const DEFAULT_STARTER_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt-starter-1',
    title: 'Briefing strategico settimanale',
    date: getTodayIso(0),
    time: '15:30',
    durationMin: 45,
    notes: 'Revisione KPI e priorità progetti (esempio).',
    status: 'scheduled',
    createdAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'apt-starter-2',
    title: 'Call fornitore prototipi',
    date: getTodayIso(1),
    time: '10:00',
    durationMin: 30,
    notes: 'Conferma materiali e tempi consegna (esempio).',
    status: 'scheduled',
    createdAt: '2026-01-10T08:05:00.000Z',
  },
];

export const DEFAULT_STARTER_TASKS: BusinessTask[] = [
  {
    id: 'tsk-starter-1',
    title: 'Caricare i file reali del business nel pannello Fonti',
    priority: 'high',
    done: false,
    createdAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'tsk-starter-2',
    title: 'Configurare il numero di telefono per le chiamate urgenti',
    priority: 'medium',
    done: false,
    createdAt: '2026-01-10T08:05:00.000Z',
  },
  {
    id: 'tsk-starter-3',
    title: 'Verificare i guardrail HANDS_OFF e cartella _raw',
    priority: 'low',
    done: true,
    createdAt: '2026-01-10T08:10:00.000Z',
  },
];

export function appointmentStartMs(apt: Pick<Appointment, 'date' | 'time'>): number {
  const iso = `${apt.date}T${apt.time}:00`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function appointmentEndMs(apt: Pick<Appointment, 'date' | 'time' | 'durationMin'>): number {
  return appointmentStartMs(apt) + Math.max(5, apt.durationMin || 30) * 60_000;
}

export function hasAppointmentConflict(
  candidate: Pick<Appointment, 'date' | 'time' | 'durationMin'> & { id?: string },
  existing: Appointment[]
): Appointment | null {
  const cStart = appointmentStartMs(candidate);
  const cEnd = appointmentEndMs(candidate);
  if (!cStart) return null;

  for (const item of existing) {
    if (item.status !== 'scheduled') continue;
    if (candidate.id && item.id === candidate.id) continue;
    const eStart = appointmentStartMs(item);
    const eEnd = appointmentEndMs(item);
    if (!eStart) continue;
    if (cStart < eEnd && eStart < cEnd) {
      return item;
    }
  }
  return null;
}

export function countAppointmentConflicts(appointments: Appointment[]): number {
  const scheduled = appointments.filter((a) => a.status === 'scheduled');
  let conflicts = 0;
  for (let i = 0; i < scheduled.length; i += 1) {
    for (let j = i + 1; j < scheduled.length; j += 1) {
      const a = scheduled[i];
      const b = scheduled[j];
      if (
        appointmentStartMs(a) < appointmentEndMs(b) &&
        appointmentStartMs(b) < appointmentEndMs(a)
      ) {
        conflicts += 1;
      }
    }
  }
  return conflicts;
}

export function sortAppointments(appointments: Appointment[]): Appointment[] {
  return [...appointments].sort((a, b) => appointmentStartMs(a) - appointmentStartMs(b));
}

export function getNextAppointment(appointments: Appointment[], nowMs: number = Date.now()): Appointment | null {
  const upcoming = sortAppointments(appointments).filter(
    (a) => a.status === 'scheduled' && appointmentEndMs(a) >= nowMs
  );
  return upcoming[0] ?? null;
}

export function formatAppointmentBriefing(apt: Appointment | null): string {
  if (!apt) {
    return 'Nessun appuntamento imminente in agenda.';
  }
  return `Prossimo appuntamento: "${apt.title}" il ${apt.date} alle ${apt.time} (${apt.durationMin} min).`;
}

export function generateExecutiveReport(params: {
  sources: BrainSourceNode[];
  tasks: BusinessTask[];
  appointments: Appointment[];
  calls: PhoneCallEvent[];
  printersTotal: number;
  printersPrinting: number;
  lightsOn: number;
  lightsTotal: number;
  nowMs?: number;
}): ExecutiveReport {
  const { sources, tasks, appointments, calls, printersTotal, printersPrinting, lightsOn, lightsTotal } = params;
  const byCategory: Record<BrainSourceCategory, number> = {
    project: 0,
    folder: 0,
    app: 0,
    file: 0,
  };
  for (const s of sources) {
    byCategory[s.category] += 1;
  }

  const doneCount = tasks.filter((t) => t.done).length;
  const openTasks = tasks.filter((t) => !t.done);
  const nextApt = getNextAppointment(appointments, params.nowMs);

  return {
    generatedAt: new Date(params.nowMs ?? Date.now()).toISOString(),
    sources: {
      total: sources.length,
      active: sources.filter((s) => s.enabled).length,
      readOnly: sources.filter((s) => s.readOnly).length,
      byCategory,
    },
    tasks: {
      total: tasks.length,
      open: openTasks.length,
      done: doneCount,
      highPriorityOpen: openTasks.filter((t) => t.priority === 'high').length,
      completionPercent: tasks.length === 0 ? 0 : Math.round((doneCount / tasks.length) * 100),
    },
    appointments: {
      totalScheduled: appointments.filter((a) => a.status === 'scheduled').length,
      conflictsCount: countAppointmentConflicts(appointments),
      nextBriefing: formatAppointmentBriefing(nextApt),
    },
    calls: {
      total: calls.length,
      urgentCount: calls.filter((c) => c.urgency === 'urgent').length,
    },
    hardware: {
      printersTotal,
      printersPrinting,
      lightsOn,
      lightsTotal,
    },
  };
}
