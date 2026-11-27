import { z } from 'zod';

export const studySessionSchema = z
  .object({
    subjectId: z.enum(['matematica', 'portugues', 'historia', 'geografia', 'ingles', 'redacao']),
    durationMinutes: z.number().int().min(1, 'Informe pelo menos 1 minuto.').max(720),
    questionsSolved: z.number().int().min(0),
    correctAnswers: z.number().int().min(0),
    isMockExam: z.boolean(),
    isReview: z.boolean(),
    notes: z.string().max(500).default(''),
  })
  .refine((data) => data.correctAnswers <= data.questionsSolved, {
    message: 'O número de acertos não pode ser maior que o de questões resolvidas.',
    path: ['correctAnswers'],
  });

export const workoutEntrySchema = z.object({
  exerciseId: z.enum(['corrida_12min', 'barra_fixa', 'flexoes', 'abdominais']),
  distanceMeters: z.number().min(0).nullable(),
  durationSeconds: z.number().int().min(0).nullable(),
  runType: z.string().max(80).nullable(),
  setsCount: z.number().int().min(0).nullable(),
  repsCount: z.number().int().min(0).nullable(),
  loadKg: z.number().min(0).nullable(),
  notes: z.string().max(500).default(''),
});

export const alarmConfigSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título do alarme.').max(80),
  description: z.string().max(200).default(''),
  kind: z.enum(['despertador', 'recorrente', 'temporizador']),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  timerSeconds: z.number().int().min(1).nullable(),
  weekdays: z.array(z.number().int().min(1).max(7)),
  enabled: z.boolean(),
});

export const backupArchiveSchema = z.object({
  version: z.literal(1),
  exportedAtISO: z.string(),
  settings: z.record(z.string(), z.unknown()),
  shiftLogs: z.array(z.record(z.string(), z.unknown())).default([]),
  collegeSubjects: z.array(z.record(z.string(), z.unknown())).default([]),
  attendanceRecords: z.array(z.record(z.string(), z.unknown())).default([]),
  academicDeadlines: z.array(z.record(z.string(), z.unknown())).default([]),
  studySessions: z.array(z.record(z.string(), z.unknown())).default([]),
  studyReviews: z.array(z.record(z.string(), z.unknown())).default([]),
  physicalGoals: z.array(z.record(z.string(), z.unknown())).default([]),
  workoutEntries: z.array(z.record(z.string(), z.unknown())).default([]),
  alarms: z.array(z.record(z.string(), z.unknown())).default([]),
  reminders: z.array(z.record(z.string(), z.unknown())).default([]),
  commitments: z.array(z.record(z.string(), z.unknown())).default([]),
});