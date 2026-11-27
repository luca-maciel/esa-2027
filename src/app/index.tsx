import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  StatusPill,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import { ESA_SUBJECTS, PHYSICAL_EXERCISES } from '../constants/militaryDefaults';
import {
  listAlarms,
  listCommitments,
  listPhysicalGoals,
  listShiftLogs,
  listStudySessions,
  listWorkoutEntries,
  loadAppSettings,
} from '../database/db';
import { getBestExerciseMetric, summarizeStudySessions } from '../services/performanceEngine';
import {
  buildStudySuggestionsForDay,
  detectWorkCollegeConflicts,
  generateShiftOccurrences,
  getCurrentWorkStatus,
} from '../services/scheduleEngine';
import { DARK_PALETTE, LIGHT_PALETTE, SPACING } from '../theme/colors';
import {
  AlarmConfig,
  AppSettings,
  CalendarCommitment,
  PhysicalGoal,
  ShiftLogEntry,
  StudySession,
  WorkoutEntry,
} from '../types/domain';

function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function formatShortDateTime(isoString: string | null): string {
  if (!isoString) return 'Não definido';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Não definido';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardScreen() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [shiftLogs, setShiftLogs] = useState<ShiftLogEntry[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [physicalGoals, setPhysicalGoals] = useState<PhysicalGoal[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [alarms, setAlarms] = useState<AlarmConfig[]>([]);
  const [commitments, setCommitments] = useState<CalendarCommitment[]>([]);

  const loadDashboardData = useCallback(async () => {
    const [
      loadedSettings,
      loadedShiftLogs,
      loadedSessions,
      loadedGoals,
      loadedWorkouts,
      loadedAlarms,
      loadedCommitments,
    ] = await Promise.all([
      loadAppSettings(),
      listShiftLogs(),
      listStudySessions(),
      listPhysicalGoals(),
      listWorkoutEntries(),
      listAlarms(),
      listCommitments(),
    ]);

    setSettings(loadedSettings);
    setShiftLogs(loadedShiftLogs);
    setStudySessions(loadedSessions);
    setPhysicalGoals(loadedGoals);
    setWorkouts(loadedWorkouts);
    setAlarms(loadedAlarms);
    setCommitments(loadedCommitments);
    setNow(new Date());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboardData();
    }, [loadDashboardData])
  );

  useEffect(() => {
    const clockInterval = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => clearInterval(clockInterval);
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadDashboardData();
    } finally {
      setRefreshing(false);
    }
  }, [loadDashboardData]);

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const workInfo = useMemo(() => {
    if (!settings) {
      return {
        status: 'sem_escala_configurada' as const,
        label: 'Carregando escala...',
        nextShiftStartISO: null,
        nextRestStartISO: null,
      };
    }
    return getCurrentWorkStatus(settings, now, shiftLogs);
  }, [settings, now, shiftLogs]);

  const conflicts = useMemo(() => {
    if (!settings) return [];
    const rangeStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const rangeEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const shifts = generateShiftOccurrences(settings, rangeStart, rangeEnd, shiftLogs);
    return detectWorkCollegeConflicts(settings, shifts);
  }, [settings, now, shiftLogs]);

  const todaySessions = useMemo(() => {
    const todayKey = now.toISOString().slice(0, 10);
    return studySessions.filter((s) => s.dateISO.slice(0, 10) === todayKey);
  }, [studySessions, now]);

  const todayStudySummary = useMemo(
    () => summarizeStudySessions(todaySessions),
    [todaySessions]
  );

  const studySuggestions = useMemo(() => {
    if (!settings) return [];
    const isRest = workInfo.status === 'em_folga_36h';
    return buildStudySuggestionsForDay(
      settings,
      isRest,
      todayStudySummary.totalMinutes,
      now.getDay()
    );
  }, [settings, workInfo.status, todayStudySummary.totalMinutes, now]);

  const todayWorkouts = useMemo(() => {
    const todayKey = now.toISOString().slice(0, 10);
    return workouts.filter((w) => w.dateISO.slice(0, 10) === todayKey);
  }, [workouts, now]);

  const activeAlarms = useMemo(
    () => alarms.filter((a) => a.enabled),
    [alarms]
  );

  const nextCommitment = useMemo(() => {
    const nowMs = now.getTime();
    return commitments.find((c) => new Date(c.endISO).getTime() >= nowMs) ?? null;
  }, [commitments, now]);

  const dailyGoalTarget = settings?.dailyStudyGoalMinutes ?? 120;
  const studyGoalReached = todayStudySummary.totalMinutes >= dailyGoalTarget;

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <View style={styles.topRow}>
          <View style={styles.flexOne}>
            <Text style={[styles.greetingText, { color: palette.textPrimary }]}>
              {getGreeting(now.getHours())}, Operador
            </Text>
            <Text style={[styles.dateTimeText, { color: palette.textSecondary }]}>
              {now.toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}{' '}
              •{' '}
              {now.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
          <StatusPill
            palette={palette}
            label={conflicts.length > 0 ? `${conflicts.length} Conflito(s)` : 'Offline Local'}
            tone={conflicts.length > 0 ? 'danger' : 'success'}
          />
        </View>
      </TacticalCard>

      {conflicts.length > 0 ? (
        <TacticalCard palette={palette} alertBorder>
          <SectionHeader
            palette={palette}
            title="Alerta de Conflito: Trabalho × Faculdade"
            subtitle="Faculdade presencial seg–sex (18:30–22:00) • Sem alteração automática"
          />
          {conflicts.slice(0, 3).map((conflict) => (
            <Text key={conflict.id} style={[styles.alertText, { color: palette.danger }]}>
              • {conflict.reason}
            </Text>
          ))}
        </TacticalCard>
      ) : null}

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Status do Trabalho & Escala 12x36"
          subtitle="Ciclo de 48h: 12h de plantão + 36h de descanso"
        />
        <Text style={[styles.highlightValue, { color: palette.textPrimary }]}>
          {workInfo.label}
        </Text>
        <View style={styles.metricRow}>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
            Próximo plantão: {formatShortDateTime(workInfo.nextShiftStartISO)}
          </Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
            Próxima folga: {formatShortDateTime(workInfo.nextRestStartISO)}
          </Text>
        </View>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Próximo Compromisso & Alarmes"
          subtitle="Agenda e alertas operacionais"
        />
        <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
          Próximo compromisso:{' '}
          {nextCommitment
            ? `${nextCommitment.title} (${formatShortDateTime(nextCommitment.startISO)})`
            : 'Nenhum compromisso futuro cadastrado'}
        </Text>
        <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
          Alarmes ativos: {activeAlarms.length}
          {activeAlarms.length > 0
            ? ` • Próximo: ${String(activeAlarms[0].hour).padStart(2, '0')}:${String(
                activeAlarms[0].minute
              ).padStart(2, '0')} (${activeAlarms[0].title})`
            : ''}
        </Text>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <View style={styles.topRow}>
          <SectionHeader
            palette={palette}
            title="Estudos ESA Hoje"
            subtitle={`Meta diária: ${dailyGoalTarget} min • ${ESA_SUBJECTS.length} matérias`}
          />
          <StatusPill
            palette={palette}
            label={studyGoalReached ? 'Meta Batida' : 'Em Andamento'}
            tone={studyGoalReached ? 'success' : 'default'}
          />
        </View>

        <Text style={[styles.highlightValue, { color: palette.textPrimary }]}>
          {todayStudySummary.totalMinutes} / {dailyGoalTarget} min estudados
        </Text>
        <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
          Questões hoje: {todayStudySummary.totalQuestions} • Aproveitamento:{' '}
          {todayStudySummary.accuracyPercent}%
        </Text>

        {studySuggestions.map((slot) => (
          <Text key={slot.id} style={[styles.bodyText, { color: palette.primarySoft }]}>
            • {slot.subjectLabel}: {slot.recommendedMinutes} min — {slot.windowLabel}
          </Text>
        ))}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Treinamento Físico & Metas TAF"
          subtitle={`Treinos registrados hoje: ${todayWorkouts.length}`}
        />
        {PHYSICAL_EXERCISES.map((ex) => {
          const goal = physicalGoals.find((g) => g.exerciseId === ex.id) ?? {
            exerciseId: ex.id,
            targetValue: 0,
            currentBaselineMin: 0,
            currentBaselineMax: 0,
          };
          const metric = getBestExerciseMetric(ex.id, workouts, goal);
          return (
            <View key={ex.id} style={styles.goalLine}>
              <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                {ex.label}: {metric.currentBest} {ex.unit} / Meta {metric.goalValue} {ex.unit}
              </Text>
              <Text
                style={[
                  styles.goalPercent,
                  { color: metric.goalReached ? palette.success : palette.textSecondary },
                ]}
              >
                {metric.progressPercent}%
              </Text>
            </View>
          );
        })}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Resumo Diário"
          subtitle="Consolidado local em SQLite"
        />
        <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
          Registros de plantão salvos: {shiftLogs.length} • Sessões de estudo totais:{' '}
          {studySessions.length} • Treinos totais: {workouts.length}
        </Text>
      </TacticalCard>
    </TacticalScreen>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  greetingText: {
    fontSize: 20,
    fontWeight: '700',
  },
  dateTimeText: {
    fontSize: 12,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  highlightValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricLabel: {
    fontSize: 13,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 18,
  },
  alertText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  goalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalPercent: {
    fontSize: 12,
    fontWeight: '700',
  },
});