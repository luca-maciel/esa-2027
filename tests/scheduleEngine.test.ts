import { DEFAULT_APP_SETTINGS, DEFAULT_PHYSICAL_GOALS } from '../src/constants/militaryDefaults';
import {
  calculatePaceMinPerKm,
  calculateSpeedKmPerHour,
  getBestExerciseMetric,
} from '../src/services/performanceEngine';
import {
  buildStudySuggestionsForDay,
  detectWorkCollegeConflicts,
  generateShiftOccurrences,
  getCurrentWorkStatus,
} from '../src/services/scheduleEngine';
import { AppSettings, WorkoutEntry } from '../src/types/domain';

describe('Motor Escala 12x36 e Conflitos ESA 2027', () => {
  test('não presume plantão quando não há data de referência cadastrada', () => {
    const start = new Date('2027-02-01T00:00:00');
    const end = new Date('2027-02-07T23:59:59');
    const shifts = generateShiftOccurrences(DEFAULT_APP_SETTINGS, start, end);
    expect(shifts).toHaveLength(0);

    const statusInfo = getCurrentWorkStatus(DEFAULT_APP_SETTINGS, new Date('2027-02-01T10:00:00'));
    expect(statusInfo.status).toBe('sem_escala_configurada');
  });

  test('gera ciclo de 48h (12h plantão + 36h descanso) a partir da data de referência', () => {
    const settings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      referenceShiftStartISO: '2027-02-01T07:00:00',
    };
    const start = new Date('2027-02-01T00:00:00');
    const end = new Date('2027-02-05T23:59:59');

    const shifts = generateShiftOccurrences(settings, start, end);
    // Dias 01/02 (07:00), 03/02 (07:00) e 05/02 (07:00)
    expect(shifts).toHaveLength(3);
    expect(new Date(shifts[0].plannedEndISO).getHours()).toBe(19);

    const diffHours =
      (new Date(shifts[1].startISO).getTime() - new Date(shifts[0].startISO).getTime()) /
      (1000 * 60 * 60);
    expect(diffHours).toBe(48);
  });

  test('identifica conflito com faculdade (seg–sex 18:30–22:00) quando saída atrasa ou sobrepõe', () => {
    const settings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      referenceShiftStartISO: '2027-02-01T09:00:00', // Segunda-feira 09:00 às 21:00
    };
    const start = new Date('2027-02-01T00:00:00');
    const end = new Date('2027-02-02T23:59:59');

    const shifts = generateShiftOccurrences(settings, start, end);
    const conflicts = detectWorkCollegeConflicts(settings, shifts);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].reason).toContain('18:30–22:00');
  });

  test('sugere blocos de estudo respeitando meta diária e priorizando folga', () => {
    const suggestions = buildStudySuggestionsForDay(DEFAULT_APP_SETTINGS, true, 0, 0);
    const totalMinutes = suggestions.reduce((sum, s) => sum + s.recommendedMinutes, 0);
    expect(totalMinutes).toBe(120);
    expect(suggestions[0].priorityReason).toContain('folga');
  });

  test('calcula pace, velocidade e evolução física do TAF', () => {
    const pace = calculatePaceMinPerKm(2400, 720); // 2,4 km em 12 min = 5.0 min/km
    const speed = calculateSpeedKmPerHour(2400, 720); // 12 km/h
    expect(pace).toBe(5);
    expect(speed).toBe(12);

    const runGoal = DEFAULT_PHYSICAL_GOALS.find((g) => g.exerciseId === 'corrida_12min')!;
    const workouts: WorkoutEntry[] = [
      {
        id: 'w1',
        dateISO: '2027-02-10T08:00:00',
        exerciseId: 'corrida_12min',
        distanceMeters: 2500,
        durationSeconds: 720,
        runType: 'Teste 12 min',
        setsCount: null,
        repsCount: null,
        loadKg: null,
        notes: '',
      },
    ];
    const progress = getBestExerciseMetric('corrida_12min', workouts, runGoal);
    expect(progress.currentBest).toBe(2500);
    expect(progress.goalValue).toBe(2800);
  });
});