import {
  AppSettings,
  ESASubjectId,
  PhysicalExerciseId,
  PhysicalGoal,
  ReminderCategory,
} from '../types/domain';

export const ESA_SUBJECTS: { id: ESASubjectId; label: string; shortLabel: string }[] = [
  { id: 'matematica', label: 'Matemática', shortLabel: 'MAT' },
  { id: 'portugues', label: 'Português', shortLabel: 'PORT' },
  { id: 'historia', label: 'História', shortLabel: 'HIST' },
  { id: 'geografia', label: 'Geografia', shortLabel: 'GEO' },
  { id: 'ingles', label: 'Inglês', shortLabel: 'ING' },
  { id: 'redacao', label: 'Redação', shortLabel: 'RED' },
];

export const PHYSICAL_EXERCISES: {
  id: PhysicalExerciseId;
  label: string;
  unit: string;
  isRun: boolean;
}[] = [
  { id: 'corrida_12min', label: 'Corrida (12 min)', unit: 'm', isRun: true },
  { id: 'barra_fixa', label: 'Barra fixa', unit: 'reps', isRun: false },
  { id: 'flexoes', label: 'Flexões', unit: 'reps', isRun: false },
  { id: 'abdominais', label: 'Abdominais', unit: 'reps', isRun: false },
];

export const DEFAULT_PHYSICAL_GOALS: PhysicalGoal[] = [
  {
    exerciseId: 'corrida_12min',
    targetValue: 2800,
    currentBaselineMin: 2000,
    currentBaselineMax: 2400,
  },
  {
    exerciseId: 'barra_fixa',
    targetValue: 12,
    currentBaselineMin: 6,
    currentBaselineMax: 9,
  },
  {
    exerciseId: 'flexoes',
    targetValue: 40,
    currentBaselineMin: 21,
    currentBaselineMax: 30,
  },
  {
    exerciseId: 'abdominais',
    targetValue: 45,
    currentBaselineMin: 20,
    currentBaselineMax: 29,
  },
];

export const REMINDER_CATEGORIES: { id: ReminderCategory; label: string }[] = [
  { id: 'estudar', label: 'Estudar' },
  { id: 'treinar', label: 'Treinar' },
  { id: 'beber_agua', label: 'Beber água' },
  { id: 'alimentar_se', label: 'Alimentar-se' },
  { id: 'revisar_conteudos', label: 'Revisar conteúdos' },
  { id: 'faculdade', label: 'Comparecer à faculdade' },
  { id: 'compromissos', label: 'Compromissos' },
  { id: 'descanso', label: 'Descanso' },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 1,
  referenceShiftStartISO: null, // Nunca presumir plantão sem data de referência cadastrada
  shiftStartHour: 7,
  shiftStartMinute: 0,
  shiftDurationHours: 12,
  restDurationHours: 36,
  collegeDays: [1, 2, 3, 4, 5], // Segunda a sexta
  collegeStartHour: 18,
  collegeStartMinute: 30,
  collegeEndHour: 22,
  collegeEndMinute: 0,
  dailyStudyGoalMinutes: 120,   // Referência inicial de ~2 horas nos períodos livres
  weeklyStudyGoalMinutes: 600,
  themeMode: 'dark',
  notificationsEnabled: true,
};