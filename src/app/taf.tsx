import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  StatusPill,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import { PHYSICAL_EXERCISES } from '../constants/militaryDefaults';
import {
  insertWorkoutEntry,
  listPhysicalGoals,
  listWorkoutEntries,
  loadAppSettings,
  updatePhysicalGoal,
} from '../database/db';
import {
  calculatePaceMinPerKm,
  calculateSpeedKmPerHour,
  formatPace,
  getBestExerciseMetric,
} from '../services/performanceEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AppSettings,
  PhysicalExerciseId,
  PhysicalGoal,
  WorkoutEntry,
} from '../types/domain';
import { workoutEntrySchema } from '../utils/validation';

export default function TafScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [goals, setGoals] = useState<PhysicalGoal[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);

  const [selectedExercise, setSelectedExercise] = useState<PhysicalExerciseId>('corrida_12min');
  const [distanceInput, setDistanceInput] = useState('2200');
  const [durationSecInput, setDurationSecInput] = useState('720');
  const [runTypeInput, setRunTypeInput] = useState('Teste 12 min');
  const [setsInput, setSetsInput] = useState('3');
  const [repsInput, setRepsInput] = useState('8');
  const [loadKgInput, setLoadKgInput] = useState('0');
  const [notesInput, setNotesInput] = useState('');

  // Edição rápida da meta do exercício selecionado
  const [goalTargetInput, setGoalTargetInput] = useState('2800');

  const syncGoalInputForExercise = useCallback(
    (exId: PhysicalExerciseId, currentGoals: PhysicalGoal[]) => {
      const found = currentGoals.find((g) => g.exerciseId === exId);
      if (found) {
        setGoalTargetInput(String(found.targetValue));
      }
    },
    []
  );

  const loadTafData = useCallback(async () => {
    const [s, g, w] = await Promise.all([
      loadAppSettings(),
      listPhysicalGoals(),
      listWorkoutEntries(),
    ]);
    setSettings(s);
    setGoals(g);
    setWorkouts(w);
    syncGoalInputForExercise(selectedExercise, g);
  }, [selectedExercise, syncGoalInputForExercise]);

  useFocusEffect(
    useCallback(() => {
      void loadTafData();
    }, [loadTafData])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  const activeExerciseMeta =
    PHYSICAL_EXERCISES.find((e) => e.id === selectedExercise) ?? PHYSICAL_EXERCISES[0];

  const handleSelectExercise = (exId: PhysicalExerciseId) => {
    setSelectedExercise(exId);
    syncGoalInputForExercise(exId, goals);
  };

  const handleSaveGoalTarget = async () => {
    const parsedTarget = Number(goalTargetInput);
    if (Number.isNaN(parsedTarget) || parsedTarget <= 0) {
      Alert.alert('Meta inválida', 'Informe um valor numérico maior que zero para a meta.');
      return;
    }
    const existing = goals.find((g) => g.exerciseId === selectedExercise);
    const updatedGoal: PhysicalGoal = {
      exerciseId: selectedExercise,
      targetValue: parsedTarget,
      currentBaselineMin: existing?.currentBaselineMin ?? 0,
      currentBaselineMax: existing?.currentBaselineMax ?? 0,
    };
    await updatePhysicalGoal(updatedGoal);
    setGoals(await listPhysicalGoals());
    Alert.alert('Meta atualizada', `Nova meta para ${activeExerciseMeta.label}: ${parsedTarget} ${activeExerciseMeta.unit}.`);
  };

  const handleSaveWorkout = async () => {
    const isRun = activeExerciseMeta.isRun;
    const distanceMeters = isRun ? Number(distanceInput) : null;
    const durationSeconds = isRun ? Number(durationSecInput) : null;
    const setsCount = !isRun ? Number(setsInput) : null;
    const repsCount = !isRun ? Number(repsInput) : null;
    const loadKg = !isRun ? Number(loadKgInput) : null;

    const parsed = workoutEntrySchema.safeParse({
      exerciseId: selectedExercise,
      distanceMeters,
      durationSeconds,
      runType: isRun ? runTypeInput.trim() || 'Treino de corrida' : null,
      setsCount,
      repsCount,
      loadKg,
      notes: notesInput.trim(),
    });

    if (!parsed.success) {
      Alert.alert('Validação', parsed.error.issues[0]?.message ?? 'Dados de treino inválidos.');
      return;
    }

    const entry: WorkoutEntry = {
      id: `wk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dateISO: new Date().toISOString(),
      exerciseId: parsed.data.exerciseId,
      distanceMeters: parsed.data.distanceMeters,
      durationSeconds: parsed.data.durationSeconds,
      runType: parsed.data.runType,
      setsCount: parsed.data.setsCount,
      repsCount: parsed.data.repsCount,
      loadKg: parsed.data.loadKg,
      notes: parsed.data.notes,
    };

    await insertWorkoutEntry(entry);
    setWorkouts(await listWorkoutEntries());
    setNotesInput('');
    Alert.alert('Treino registrado', 'Resultado salvo no histórico do TAF.');
  };

  const previewPace = calculatePaceMinPerKm(Number(distanceInput), Number(durationSecInput));
  const previewSpeed = calculateSpeedKmPerHour(Number(distanceInput), Number(durationSecInput));

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Metas & Resultados do TAF"
          subtitle="Acompanhamento de evolução física para ESA"
        />
        {PHYSICAL_EXERCISES.map((ex) => {
          const goal = goals.find((g) => g.exerciseId === ex.id) ?? {
            exerciseId: ex.id,
            targetValue: 0,
            currentBaselineMin: 0,
            currentBaselineMax: 0,
          };
          const metric = getBestExerciseMetric(ex.id, workouts, goal);
          return (
            <View key={ex.id} style={styles.goalBlock}>
              <View style={styles.rowBetween}>
                <Text style={[styles.exerciseTitle, { color: palette.textPrimary }]}>
                  {ex.label}
                </Text>
                <StatusPill
                  palette={palette}
                  label={metric.goalReached ? 'Meta Batida' : `${metric.progressPercent}%`}
                  tone={metric.goalReached ? 'success' : 'default'}
                />
              </View>
              <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
                Melhor/Atual: {metric.currentBest} {ex.unit} • Meta: {metric.goalValue} {ex.unit}{' '}
                (Ref. inicial: {goal.currentBaselineMin}–{goal.currentBaselineMax} {ex.unit})
              </Text>
            </View>
          );
        })}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Registrar Treino / Teste"
          subtitle="Selecione o exercício e preencha os dados"
        />
        <View style={styles.chipsRow}>
          {PHYSICAL_EXERCISES.map((ex) => {
            const active = selectedExercise === ex.id;
            return (
              <Pressable
                key={ex.id}
                onPress={() => handleSelectExercise(ex.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceElevated,
                    borderColor: active ? palette.primarySoft : palette.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                  {ex.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeExerciseMeta.isRun ? (
          <>
            <View style={styles.row}>
              <View style={styles.flexOne}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Distância (m)</Text>
                <TextInput
                  value={distanceInput}
                  onChangeText={setDistanceInput}
                  keyboardType="numeric"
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
                <Text style={[styles.label, { color: palette.textSecondary }]}>Tempo (seg)</Text>
                <TextInput
                  value={durationSecInput}
                  onChangeText={setDurationSecInput}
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
            <TextInput
              value={runTypeInput}
              onChangeText={setRunTypeInput}
              placeholder="Tipo de treino (ex.: Teste 12 min, Tiro, Rodagem)"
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
            <Text style={[styles.bodyText, { color: palette.primarySoft }]}>
              Pace estimado: {formatPace(previewPace)} • Velocidade média:{' '}
              {previewSpeed !== null ? `${previewSpeed} km/h` : '—'}
            </Text>
          </>
        ) : (
          <View style={styles.row}>
            <View style={styles.flexOne}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Séries</Text>
              <TextInput
                value={setsInput}
                onChangeText={setSetsInput}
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
              <Text style={[styles.label, { color: palette.textSecondary }]}>Repetições</Text>
              <TextInput
                value={repsInput}
                onChangeText={setRepsInput}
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
              <Text style={[styles.label, { color: palette.textSecondary }]}>Carga (kg)</Text>
              <TextInput
                value={loadKgInput}
                onChangeText={setLoadKgInput}
                keyboardType="numeric"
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
        )}

        <TextInput
          value={notesInput}
          onChangeText={setNotesInput}
          placeholder="Observações do treino"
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
          title="Salvar Registro de Treino"
          onPress={() => {
            void handleSaveWorkout();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title={`Atualizar Meta — ${activeExerciseMeta.label}`}
          subtitle={`Unidade: ${activeExerciseMeta.unit}`}
        />
        <View style={styles.row}>
          <TextInput
            value={goalTargetInput}
            onChangeText={setGoalTargetInput}
            keyboardType="numeric"
            style={[
              styles.input,
              styles.flexOne,
              {
                color: palette.textPrimary,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.border,
              },
            ]}
          />
          <TacticalButton
            palette={palette}
            title="Salvar Meta"
            variant="secondary"
            onPress={() => {
              void handleSaveGoalTarget();
            }}
          />
        </View>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Histórico de Treinos"
          subtitle={`Registros salvos: ${workouts.length}`}
        />
        {workouts.slice(0, 8).map((w) => {
          const pace = calculatePaceMinPerKm(w.distanceMeters, w.durationSeconds);
          return (
            <Text key={w.id} style={[styles.bodyText, { color: palette.textSecondary }]}>
              • {new Date(w.dateISO).toLocaleDateString('pt-BR')} — {w.exerciseId}:{' '}
              {w.distanceMeters !== null
                ? `${w.distanceMeters}m (${formatPace(pace)})`
                : `${w.setsCount ?? 1}x${w.repsCount ?? 0} reps`}
            </Text>
          );
        })}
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
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  goalBlock: {
    gap: 2,
    paddingVertical: 3,
  },
  exerciseTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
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
});