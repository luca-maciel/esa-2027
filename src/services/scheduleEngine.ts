import { ESA_SUBJECTS } from '../constants/militaryDefaults';
import {
  AppSettings,
  ESASubjectId,
  ShiftLogEntry,
} from '../types/domain';

export interface ShiftOccurrence {
  startISO: string;
  plannedEndISO: string;
  restEndISO: string;
  status: 'agendado' | 'em_andamento' | 'concluido';
}

export interface RestWindow {
  startISO: string;
  endISO: string;
  durationHours: number;
}

export interface ScheduleConflict {
  id: string;
  dateLabel: string;
  shiftStartISO: string;
  shiftEndISO: string;
  collegeStartISO: string;
  collegeEndISO: string;
  reason: string;
}

export type OperationalWorkStatus =
  | 'sem_escala_configurada'
  | 'em_plantao'
  | 'em_folga_36h'
  | 'aguardando_proximo_plantao';

export interface StudySlotSuggestion {
  id: string;
  subjectId: ESASubjectId;
  subjectLabel: string;
  recommendedMinutes: number;
  windowLabel: string;
  priorityReason: string;
}

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/**
 * Gera plantões do ciclo 12x36 a partir de `settings.referenceShiftStartISO`.
 * Se não houver data de referência cadastrada, retorna lista vazia sem presumir datas.
 */
export function generateShiftOccurrences(
  settings: AppSettings,
  rangeStart: Date,
  rangeEnd: Date,
  shiftLogs: ShiftLogEntry[] = []
): ShiftOccurrence[] {
  if (!settings.referenceShiftStartISO || rangeEnd < rangeStart) {
    return [];
  }

  const refDate = new Date(settings.referenceShiftStartISO);
  if (Number.isNaN(refDate.getTime())) {
    return [];
  }

  const shiftMs = settings.shiftDurationHours * HOUR_MS;
  const cycleMs = (settings.shiftDurationHours + settings.restDurationHours) * HOUR_MS; // 12h + 36h = 48h

  let currentStartMs = refDate.getTime();

  if (currentStartMs < rangeStart.getTime()) {
    const delta = rangeStart.getTime() - currentStartMs;
    const cyclesToJump = Math.floor(delta / cycleMs);
    currentStartMs += cyclesToJump * cycleMs;

    while (currentStartMs + shiftMs < rangeStart.getTime()) {
      currentStartMs += cycleMs;
    }
  }

  const logsByDay = new Map<string, ShiftLogEntry>();
  for (const log of shiftLogs) {
    const key = log.shiftDateISO.slice(0, 10);
    logsByDay.set(key, log);
  }

  const occurrences: ShiftOccurrence[] = [];
  const nowMs = Date.now();

  while (currentStartMs <= rangeEnd.getTime()) {
    const startDate = new Date(currentStartMs);
    const dayKey = startDate.toISOString().slice(0, 10);
    const matchingLog = logsByDay.get(dayKey);

    const plannedEndMs = currentStartMs + shiftMs;
    const effectiveEndMs = matchingLog?.actualEndISO
      ? Math.max(plannedEndMs, new Date(matchingLog.actualEndISO).getTime())
      : plannedEndMs;

    const restEndMs = currentStartMs + cycleMs;

    let status: ShiftOccurrence['status'] = 'agendado';
    if (nowMs >= currentStartMs && nowMs <= effectiveEndMs) {
      status = 'em_andamento';
    } else if (nowMs > effectiveEndMs) {
      status = 'concluido';
    }

    if (effectiveEndMs >= rangeStart.getTime()) {
      occurrences.push({
        startISO: startDate.toISOString(),
        plannedEndISO: new Date(effectiveEndMs).toISOString(),
        restEndISO: new Date(restEndMs).toISOString(),
        status,
      });
    }

    currentStartMs += cycleMs;
  }

  return occurrences;
}

/**
 * Gera janelas de descanso de 36 horas após cada plantão.
 */
export function generateRestWindows(
  shifts: ShiftOccurrence[],
  restDurationHours = 36
): RestWindow[] {
  return shifts.map((shift) => {
    const startMs = new Date(shift.plannedEndISO).getTime();
    const endMs = new Date(shift.restEndISO).getTime();
    const actualHours = Math.max(0, Math.round(((endMs - startMs) / HOUR_MS) * 10) / 10);
    return {
      startISO: new Date(startMs).toISOString(),
      endISO: new Date(endMs).toISOString(),
      durationHours: actualHours > 0 ? actualHours : restDurationHours,
    };
  });
}

/**
 * Determina o status operacional atual no trabalho com base na escala 12x36.
 */
export function getCurrentWorkStatus(
  settings: AppSettings,
  now: Date = new Date(),
  shiftLogs: ShiftLogEntry[] = []
): {
  status: OperationalWorkStatus;
  label: string;
  nextShiftStartISO: string | null;
  nextRestStartISO: string | null;
} {
  if (!settings.referenceShiftStartISO) {
    return {
      status: 'sem_escala_configurada',
      label: 'Escala não configurada (informe a data de referência)',
      nextShiftStartISO: null,
      nextRestStartISO: null,
    };
  }

  const windowStart = new Date(now.getTime() - 48 * HOUR_MS);
  const windowEnd = new Date(now.getTime() + 14 * 24 * HOUR_MS);
  const shifts = generateShiftOccurrences(settings, windowStart, windowEnd, shiftLogs);
  const nowMs = now.getTime();

  const activeShift = shifts.find((s) => {
    const startMs = new Date(s.startISO).getTime();
    const endMs = new Date(s.plannedEndISO).getTime();
    return nowMs >= startMs && nowMs <= endMs;
  });

  const nextShift = shifts.find((s) => new Date(s.startISO).getTime() > nowMs) ?? null;
  const lastCompletedOrActive = [...shifts]
    .reverse()
    .find((s) => new Date(s.plannedEndISO).getTime() <= nowMs);

  const nextRestStartISO = activeShift
    ? activeShift.plannedEndISO
    : nextShift
    ? nextShift.startISO
    : null;

  if (activeShift) {
    return {
      status: 'em_plantao',
      label: 'Em plantão (12x36)',
      nextShiftStartISO: nextShift?.startISO ?? null,
      nextRestStartISO: activeShift.plannedEndISO,
    };
  }

  if (lastCompletedOrActive) {
    const restStartMs = new Date(lastCompletedOrActive.plannedEndISO).getTime();
    const restEndMs = new Date(lastCompletedOrActive.restEndISO).getTime();
    if (nowMs >= restStartMs && nowMs <= restEndMs) {
      return {
        status: 'em_folga_36h',
        label: 'Em folga (janela de 36h)',
        nextShiftStartISO: nextShift?.startISO ?? null,
        nextRestStartISO: null,
      };
    }
  }

  return {
    status: 'aguardando_proximo_plantao',
    label: 'Período livre / Aguardando próximo plantão',
    nextShiftStartISO: nextShift?.startISO ?? null,
    nextRestStartISO,
  };
}

/**
 * Converte dia da semana JS (0=Dom..6=Sáb) para padrão ISO (1=Seg..7=Dom).
 */
function toIsoWeekday(jsWeekday: number): number {
  return jsWeekday === 0 ? 7 : jsWeekday;
}

/**
 * Identifica conflitos reais entre plantões (12x36) e aulas da faculdade (Seg–Sex, 18:30–22:00).
 * Nunca altera automaticamente datas ou compromissos.
 */
export function detectWorkCollegeConflicts(
  settings: AppSettings,
  shifts: ShiftOccurrence[]
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  for (const shift of shifts) {
    const shiftStartMs = new Date(shift.startISO).getTime();
    const shiftEndMs = new Date(shift.plannedEndISO).getTime();

    const cursor = new Date(shift.startISO);
    cursor.setHours(0, 0, 0, 0);

    const endDay = new Date(shift.plannedEndISO);
    endDay.setHours(23, 59, 59, 999);

    while (cursor.getTime() <= endDay.getTime()) {
      const isoWeekday = toIsoWeekday(cursor.getDay());
      if (settings.collegeDays.includes(isoWeekday)) {
        const collegeStart = new Date(cursor);
        collegeStart.setHours(settings.collegeStartHour, settings.collegeStartMinute, 0, 0);

        const collegeEnd = new Date(cursor);
        collegeEnd.setHours(settings.collegeEndHour, settings.collegeEndMinute, 0, 0);

        const overlapStartMs = Math.max(shiftStartMs, collegeStart.getTime());
        const overlapEndMs = Math.min(shiftEndMs, collegeEnd.getTime());

        if (overlapStartMs < overlapEndMs) {
          const overlapMinutes = Math.round((overlapEndMs - overlapStartMs) / MINUTE_MS);
          const dayStr = cursor.toLocaleDateString('pt-BR');
          const startStr = new Date(shift.startISO).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const endStr = new Date(shift.plannedEndISO).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          });

          conflicts.push({
            id: `${shift.startISO}-${dayStr}`,
            dateLabel: dayStr,
            shiftStartISO: shift.startISO,
            shiftEndISO: shift.plannedEndISO,
            collegeStartISO: collegeStart.toISOString(),
            collegeEndISO: collegeEnd.toISOString(),
            reason: `Conflito em ${dayStr}: plantão (${startStr}–${endStr}) sobrepõe a faculdade (18:30–22:00) em ${overlapMinutes} min.`,
          });
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  return conflicts;
}

/**
 * Sugere blocos de estudo ESA priorizando períodos de folga e respeitando a meta diária (padrão 120 min).
 */
export function buildStudySuggestionsForDay(
  settings: AppSettings,
  isRestDayOrWindow: boolean,
  studiedMinutesToday: number,
  dayIndexOffset = 0
): StudySlotSuggestion[] {
  const remainingMinutes = Math.max(0, settings.dailyStudyGoalMinutes - studiedMinutesToday);
  if (remainingMinutes === 0) {
    return [];
  }

  const subjectsToSchedule = ESA_SUBJECTS.slice(0, 3).map((subj, idx) => {
    const rotated = ESA_SUBJECTS[(idx + dayIndexOffset) % ESA_SUBJECTS.length];
    return rotated;
  });

  const blockMinutes = Math.max(20, Math.round(remainingMinutes / subjectsToSchedule.length));
  const windowLabel = isRestDayOrWindow
    ? 'Janela prioritária em folga (preservando sono)'
    : 'Janela livre fora de plantão e aula (18:30–22:00)';

  return subjectsToSchedule.map((subj, index) => {
    const allocated =
      index === subjectsToSchedule.length - 1
        ? Math.max(15, remainingMinutes - blockMinutes * (subjectsToSchedule.length - 1))
        : Math.min(blockMinutes, remainingMinutes);

    return {
      id: `${subj.id}-${index}`,
      subjectId: subj.id,
      subjectLabel: subj.label,
      recommendedMinutes: allocated,
      windowLabel,
      priorityReason: isRestDayOrWindow
        ? 'Prioridade alta em dia/janela de folga da escala 12x36.'
        : 'Encaixe em horário livre sem conflito com faculdade.',
    };
  });
}