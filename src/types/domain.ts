import { AppThemeMode } from '../theme/colors';

export type ESASubjectId =
  | 'matematica'
  | 'portugues'
  | 'historia'
  | 'geografia'
  | 'ingles'
  | 'redacao';

export type AttendanceStatus = 'presente' | 'atraso' | 'falta' | 'pendente';

export type AcademicTaskType = 'prova' | 'trabalho' | 'prazo';

export type PhysicalExerciseId =
  | 'corrida_12min'
  | 'barra_fixa'
  | 'flexoes'
  | 'abdominais';

export type AlarmKind = 'despertador' | 'recorrente' | 'temporizador';

export type ReminderCategory =
  | 'estudar'
  | 'treinar'
  | 'beber_agua'
  | 'alimentar_se'
  | 'revisar_conteudos'
  | 'faculdade'
  | 'compromissos'
  | 'descanso';

export interface AppSettings {
  id: number;
  referenceShiftStartISO: string | null; // Null até o usuário cadastrar a data de referência
  shiftStartHour: number;
  shiftStartMinute: number;
  shiftDurationHours: number;
  restDurationHours: number;
  collegeDays: number[]; // 1=Seg ... 5=Sex (ISO weekday)
  collegeStartHour: number;
  collegeStartMinute: number;
  collegeEndHour: number;
  collegeEndMinute: number;
  dailyStudyGoalMinutes: number;
  weeklyStudyGoalMinutes: number;
  themeMode: AppThemeMode;
  notificationsEnabled: boolean;
}

export interface ShiftLogEntry {
  id: string;
  shiftDateISO: string;
  plannedStartISO: string;
  plannedEndISO: string;
  actualEndISO: string | null;
  delayMinutes: number;
  notes: string;
}

export interface CollegeSubject {
  id: string;
  name: string;
  weekday: number; // 1=Seg ... 5=Sex
  startTime: string; // "18:30"
  endTime: string;   // "22:00"
}

export interface CollegeAttendanceRecord {
  id: string;
  dateISO: string;
  subjectId: string;
  status: AttendanceStatus;
  lateMinutes: number;
  notes: string;
}

export interface AcademicDeadline {
  id: string;
  title: string;
  subjectName: string;
  taskType: AcademicTaskType;
  dueDateISO: string;
  completed: boolean;
}

export interface StudySession {
  id: string;
  dateISO: string;
  subjectId: ESASubjectId;
  durationMinutes: number;
  questionsSolved: number;
  correctAnswers: number;
  isMockExam: boolean;
  isReview: boolean;
  notes: string;
}

export interface StudyReviewItem {
  id: string;
  subjectId: ESASubjectId;
  topic: string;
  scheduledDateISO: string;
  completed: boolean;
}

export interface PhysicalGoal {
  exerciseId: PhysicalExerciseId;
  targetValue: number;
  currentBaselineMin: number;
  currentBaselineMax: number;
}

export interface WorkoutEntry {
  id: string;
  dateISO: string;
  exerciseId: PhysicalExerciseId;
  distanceMeters: number | null;
  durationSeconds: number | null;
  runType: string | null;
  setsCount: number | null;
  repsCount: number | null;
  loadKg: number | null;
  notes: string;
}

export interface AlarmConfig {
  id: string;
  title: string;
  description: string;
  kind: AlarmKind;
  hour: number;
  minute: number;
  timerSeconds: number | null;
  weekdays: number[]; // 1=Dom ... 7=Sáb
  enabled: boolean;
  nativeAlarmId: string | null;
}

export interface ReminderConfig {
  id: string;
  title: string;
  category: ReminderCategory;
  hour: number;
  minute: number;
  weekdays: number[]; // vazio = todos os dias
  enabled: boolean;
}

export interface CalendarCommitment {
  id: string;
  title: string;
  startISO: string;
  endISO: string;
  category: string;
  notes: string;
}