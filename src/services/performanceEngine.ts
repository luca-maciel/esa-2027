import {
  PhysicalExerciseId,
  PhysicalGoal,
  StudySession,
  WorkoutEntry,
} from '../types/domain';

export function calculatePaceMinPerKm(
  distanceMeters: number | null,
  durationSeconds: number | null
): number | null {
  if (!distanceMeters || distanceMeters <= 0 || !durationSeconds || durationSeconds <= 0) {
    return null;
  }
  const km = distanceMeters / 1000;
  const minutes = durationSeconds / 60;
  return Number((minutes / km).toFixed(2));
}

export function calculateSpeedKmPerHour(
  distanceMeters: number | null,
  durationSeconds: number | null
): number | null {
  if (!distanceMeters || distanceMeters <= 0 || !durationSeconds || durationSeconds <= 0) {
    return null;
  }
  const km = distanceMeters / 1000;
  const hours = durationSeconds / 3600;
  return Number((km / hours).toFixed(2));
}

export function formatPace(paceMinPerKm: number | null): string {
  if (paceMinPerKm === null || !Number.isFinite(paceMinPerKm)) {
    return '—';
  }
  const mins = Math.floor(paceMinPerKm);
  const secs = Math.round((paceMinPerKm - mins) * 60);
  return `${mins}:${secs.toString().padStart(2, '0')} min/km`;
}

export function calculateAccuracyPercentage(
  questionsSolved: number,
  correctAnswers: number
): number {
  if (questionsSolved <= 0) return 0;
  return Math.round((correctAnswers / questionsSolved) * 100);
}

export function getBestExerciseMetric(
  exerciseId: PhysicalExerciseId,
  workouts: WorkoutEntry[],
  goal: PhysicalGoal
): {
  currentBest: number;
  goalValue: number;
  progressPercent: number;
  goalReached: boolean;
} {
  const matching = workouts.filter((w) => w.exerciseId === exerciseId);

  let currentBest = goal.currentBaselineMin;
  if (matching.length > 0) {
    if (exerciseId === 'corrida_12min') {
      const distances = matching
        .map((w) => w.distanceMeters ?? 0)
        .filter((d) => d > 0);
      if (distances.length > 0) {
        currentBest = Math.max(...distances);
      }
    } else {
      const reps = matching
        .map((w) => {
          if (w.repsCount && w.repsCount > 0 && w.setsCount && w.setsCount > 1) {
            return w.repsCount;
          }
          return w.repsCount ?? 0;
        })
        .filter((r) => r > 0);
      if (reps.length > 0) {
        currentBest = Math.max(...reps);
      }
    }
  }

  const target = goal.targetValue > 0 ? goal.targetValue : 1;
  const progressPercent = Math.min(100, Math.round((currentBest / target) * 100));

  return {
    currentBest,
    goalValue: goal.targetValue,
    progressPercent,
    goalReached: currentBest >= goal.targetValue,
  };
}

export function summarizeStudySessions(sessions: StudySession[]): {
  totalMinutes: number;
  totalQuestions: number;
  totalCorrect: number;
  accuracyPercent: number;
} {
  const totalMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const totalQuestions = sessions.reduce((acc, s) => acc + s.questionsSolved, 0);
  const totalCorrect = sessions.reduce((acc, s) => acc + s.correctAnswers, 0);
  return {
    totalMinutes,
    totalQuestions,
    totalCorrect,
    accuracyPercent: calculateAccuracyPercentage(totalQuestions, totalCorrect),
  };
}