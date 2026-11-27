import React, { useCallback, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import { ESA_SUBJECTS, PHYSICAL_EXERCISES } from '../constants/militaryDefaults';
import {
  listPhysicalGoals,
  listStudySessions,
  listWorkoutEntries,
  loadAppSettings,
  saveAppSettings,
} from '../database/db';
import { exportBackupFile, importBackupFromFileUri } from '../services/backupService';
import {
  calculateAccuracyPercentage,
  calculatePaceMinPerKm,
  formatPace,
  getBestExerciseMetric,
  summarizeStudySessions,
} from '../services/performanceEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AppSettings,
  PhysicalGoal,
  StudySession,
  WorkoutEntry,
} from '../types/domain';

export default function RelatoriosScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [goals, setGoals] = useState<PhysicalGoal[]>([]);

  const [dailyGoalInput, setDailyGoalInput] = useState('120');
  const [weeklyGoalInput, setWeeklyGoalInput] = useState('600');
  const [importUriInput, setImportUriInput] = useState('');

  const loadReportData = useCallback(async () => {
    const [s, sess, wk, gl] = await Promise.all([
      loadAppSettings(),
      listStudySessions(),
      listWorkoutEntries(),
      listPhysicalGoals(),
    ]);
    setSettings(s);
    setSessions(sess);
    setWorkouts(wk);
    setGoals(gl);
    setDailyGoalInput(String(s.dailyStudyGoalMinutes));
    setWeeklyGoalInput(String(s.weeklyStudyGoalMinutes));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadReportData();
    }, [loadReportData])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const handleToggleTheme = async () => {
    if (!settings) return;
    const nextTheme = settings.themeMode === 'dark' ? 'light' : 'dark';
    const updated: AppSettings = { ...settings, themeMode: nextTheme };
    await saveAppSettings(updated);
    setSettings(updated);
  };

  const handleSaveGoals = async () => {
    if (!settings) return;
    const daily = Number(dailyGoalInput);
    const weekly = Number(weeklyGoalInput);
    if (Number.isNaN(daily) || daily < 10 || Number.isNaN(weekly) || weekly < 10) {
      Alert.alert('Metas inválidas', 'Informe metas em minutos (mínimo 10).');
      return;
    }
    const updated: AppSettings = {
      ...settings,
      dailyStudyGoalMinutes: daily,
      weeklyStudyGoalMinutes: weekly,
    };
    await saveAppSettings(updated);
    setSettings(updated);
    Alert.alert('Metas salvas', 'Metas diária e semanal de estudo atualizadas.');
  };

  const handleExportBackup = async () => {
    try {
      const res = await exportBackupFile();
      setImportUriInput(res.fileUri);
      Alert.alert('Backup exportado', `Arquivo JSON gerado em:\n${res.fileUri}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao exportar backup.';
      Alert.alert('Erro no backup', msg);
    }
  };

  const handleImportBackup = async () => {
    const uri = importUriInput.trim();
    if (!uri) {
      Alert.alert('Caminho vazio', 'Informe o URI do arquivo JSON para restaurar.');
      return;
    }
    try {
      await importBackupFromFileUri(uri);
      await loadReportData();
      Alert.alert('Backup restaurado', 'Dados carregados para o SQLite local.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao importar backup.';
      Alert.alert('Erro na importação', msg);
    }
  };

  const studySummary = useMemo(() => summarizeStudySessions(sessions), [sessions]);

  const runStats = useMemo(() => {
    const runs = workouts.filter((w) => w.exerciseId === 'corrida_12min');
    const totalMeters = runs.reduce((acc, r) => acc + (r.distanceMeters ?? 0), 0);
    const bestRun = runs.reduce<WorkoutEntry | null>((best, curr) => {
      if (!best) return curr;
      return (curr.distanceMeters ?? 0) > (best.distanceMeters ?? 0) ? curr : best;
    }, null);
    const bestPace = bestRun
      ? calculatePaceMinPerKm(bestRun.distanceMeters, bestRun.durationSeconds)
      : null;

    return {
      totalKm: Number((totalMeters / 1000).toFixed(2)),
      bestPaceFormatted: formatPace(bestPace),
      workoutsCount: workouts.length,
    };
  }, [workouts]);

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Relatório de Estudos ESA"
          subtitle="Horas estudadas, questões, aproveitamento e consistência"
        />
        <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
          Horas estudadas: {(studySummary.totalMinutes / 60).toFixed(1)} h (
          {studySummary.totalMinutes} min)
        </Text>
        <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
          Questões resolvidas: {studySummary.totalQuestions} • Aproveitamento geral:{' '}
          {studySummary.accuracyPercent}%
        </Text>

        {ESA_SUBJECTS.map((subj) => {
          const list = sessions.filter((s) => s.subjectId === subj.id);
          const q = list.reduce((a, b) => a + b.questionsSolved, 0);
          const c = list.reduce((a, b) => a + b.correctAnswers, 0);
          const mins = list.reduce((a, b) => a + b.durationMinutes, 0);
          return (
            <Text key={subj.id} style={[styles.subText, { color: palette.textSecondary }]}>
              • {subj.label}: {mins} min • {c}/{q} questões ({calculateAccuracyPercentage(q, c)}%)
            </Text>
          );
        })}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Relatório Físico & TAF"
          subtitle="Distância acumulada, melhor pace, frequência e metas"
        />
        <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
          Distância acumulada: {runStats.totalKm} km • Melhor pace registrado:{' '}
          {runStats.bestPaceFormatted} • Treinos: {runStats.workoutsCount}
        </Text>

        {PHYSICAL_EXERCISES.map((ex) => {
          const goal = goals.find((g) => g.exerciseId === ex.id) ?? {
            exerciseId: ex.id,
            targetValue: 0,
            currentBaselineMin: 0,
            currentBaselineMax: 0,
          };
          const metric = getBestExerciseMetric(ex.id, workouts, goal);
          return (
            <Text key={ex.id} style={[styles.subText, { color: palette.textSecondary }]}>
              • {ex.label}: {metric.currentBest}/{metric.goalValue} {ex.unit} (
              {metric.progressPercent}% da meta)
            </Text>
          );
        })}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Configurações & Tema"
          subtitle="Tema escuro padrão ou claro operacional"
        />
        <TacticalButton
          palette={palette}
          title={`Alternar Tema (Atual: ${settings?.themeMode === 'light' ? 'Claro' : 'Escuro'})`}
          variant="secondary"
          onPress={() => {
            void handleToggleTheme();
          }}
        />
        <View style={styles.row}>
          <View style={styles.flexOne}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Meta diária (min)</Text>
            <TextInput
              value={dailyGoalInput}
              onChangeText={setDailyGoalInput}
              keyboardType="number-pad"
              style={[
                styles.input,
                {
                  color: palette.textPrimary,
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            />
          </View>
          <View style={styles.flexOne}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Meta semanal (min)</Text>
            <TextInput
              value={weeklyGoalInput}
              onChangeText={setWeeklyGoalInput}
              keyboardType="number-pad"
              style={[
                styles.input,
                {
                  color: palette.textPrimary,
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            />
          </View>
        </View>
        <TacticalButton
          palette={palette}
          title="Salvar Metas de Estudo"
          onPress={() => {
            void handleSaveGoals();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Backup & Restauração Local (JSON)"
          subtitle="Armazenamento offline no aparelho com exportação/importação"
        />
        <TacticalButton
          palette={palette}
          title="Exportar Backup JSON"
          onPress={() => {
            void handleExportBackup();
          }}
        />
        <TextInput
          value={importUriInput}
          onChangeText={setImportUriInput}
          placeholder="URI do arquivo JSON para importar (ex.: file://...)"
          placeholderTextColor={palette.textSecondary}
          style={[
            styles.input,
            {
              color: palette.textPrimary,
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.border,
            },
          ]}
        />
        <TacticalButton
          palette={palette}
          title="Importar e Restaurar Backup"
          variant="secondary"
          onPress={() => {
            void handleImportBackup();
          }}
        />
      </TacticalCard>
    </TacticalScreen>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 9,
    fontSize: 13,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 18,
  },
  subText: {
    fontSize: 12,
    lineHeight: 17,
  },
});