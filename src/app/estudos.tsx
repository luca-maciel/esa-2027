import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  StatusPill,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import { ESA_SUBJECTS } from '../constants/militaryDefaults';
import {
  insertStudySession,
  listShiftLogs,
  listStudyReviews,
  listStudySessions,
  loadAppSettings,
  upsertStudyReview,
} from '../database/db';
import { calculateAccuracyPercentage, summarizeStudySessions } from '../services/performanceEngine';
import { buildStudySuggestionsForDay, getCurrentWorkStatus } from '../services/scheduleEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AppSettings,
  ESASubjectId,
  ShiftLogEntry,
  StudyReviewItem,
  StudySession,
} from '../types/domain';
import { studySessionSchema } from '../utils/validation';

export default function EstudosScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [reviews, setReviews] = useState<StudyReviewItem[]>([]);
  const [shiftLogs, setShiftLogs] = useState<ShiftLogEntry[]>([]);

  const [selectedSubject, setSelectedSubject] = useState<ESASubjectId>('matematica');
  const [durationInput, setDurationInput] = useState('30');
  const [questionsInput, setQuestionsInput] = useState('10');
  const [correctInput, setCorrectInput] = useState('7');
  const [notesInput, setNotesInput] = useState('');
  const [isMockExam, setIsMockExam] = useState(false);
  const [isReview, setIsReview] = useState(false);

  // Pomodoro configurável
  const [pomodoroMinutesInput, setPomodoroMinutesInput] = useState('25');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);

  // Revisão programada
  const [reviewTopicInput, setReviewTopicInput] = useState('');

  const loadStudyData = useCallback(async () => {
    const [s, sess, rev, logs] = await Promise.all([
      loadAppSettings(),
      listStudySessions(),
      listStudyReviews(),
      listShiftLogs(),
    ]);
    setSettings(s);
    setSessions(sess);
    setReviews(rev);
    setShiftLogs(logs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStudyData();
    }, [loadStudyData])
  );

  useEffect(() => {
    if (!pomodoroRunning) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          Alert.alert('Ciclo Pomodoro concluído', 'Hora de registrar a sessão ou fazer pausa tática.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [pomodoroRunning]);

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const handleApplyPomodoroDuration = () => {
    const mins = Number(pomodoroMinutesInput);
    if (Number.isNaN(mins) || mins < 1 || mins > 180) {
      Alert.alert('Tempo inválido', 'Informe entre 1 e 180 minutos para o Pomodoro.');
      return;
    }
    setPomodoroRunning(false);
    setSecondsLeft(mins * 60);
  };

  const handleSaveSession = async () => {
    const parsed = studySessionSchema.safeParse({
      subjectId: selectedSubject,
      durationMinutes: Number(durationInput),
      questionsSolved: Number(questionsInput),
      correctAnswers: Number(correctInput),
      isMockExam,
      isReview,
      notes: notesInput.trim(),
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Dados de estudo inválidos.';
      Alert.alert('Validação', firstIssue);
      return;
    }

    const session: StudySession = {
      id: `study-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dateISO: new Date().toISOString(),
      subjectId: parsed.data.subjectId,
      durationMinutes: parsed.data.durationMinutes,
      questionsSolved: parsed.data.questionsSolved,
      correctAnswers: parsed.data.correctAnswers,
      isMockExam: parsed.data.isMockExam,
      isReview: parsed.data.isReview,
      notes: parsed.data.notes,
    };

    await insertStudySession(session);
    setSessions(await listStudySessions());
    setNotesInput('');
    Alert.alert('Sessão salva', 'Estudo ESA registrado no banco local.');
  };

  const handleAddReview = async () => {
    const topic = reviewTopicInput.trim();
    if (!topic) {
      Alert.alert('Tema obrigatório', 'Digite o assunto da revisão programada.');
      return;
    }
    const nextReviewDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const item: StudyReviewItem = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      subjectId: selectedSubject,
      topic,
      scheduledDateISO: nextReviewDate,
      completed: false,
    };
    await upsertStudyReview(item);
    setReviews(await listStudyReviews());
    setReviewTopicInput('');
  };

  const handleToggleReview = async (item: StudyReviewItem) => {
    await upsertStudyReview({ ...item, completed: !item.completed });
    setReviews(await listStudyReviews());
  };

  const overallSummary = useMemo(() => summarizeStudySessions(sessions), [sessions]);

  const workStatus = useMemo(() => {
    if (!settings) return null;
    return getCurrentWorkStatus(settings, new Date(), shiftLogs);
  }, [settings, shiftLogs]);

  const todayMinutes = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    return sessions
      .filter((s) => s.dateISO.slice(0, 10) === todayKey)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions]);

  const suggestions = useMemo(() => {
    if (!settings) return [];
    const isRest = workStatus?.status === 'em_folga_36h';
    return buildStudySuggestionsForDay(settings, isRest, todayMinutes, new Date().getDay());
  }, [settings, workStatus, todayMinutes]);

  const formattedClock = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <View style={styles.rowBetween}>
          <SectionHeader
            palette={palette}
            title="Estudos ESA — 6 Matérias"
            subtitle={`Meta inicial: ${settings?.dailyStudyGoalMinutes ?? 120} min/dia • Foco nas folgas`}
          />
          <StatusPill
            palette={palette}
            label={`${overallSummary.accuracyPercent}% Acertos`}
            tone={overallSummary.accuracyPercent >= 70 ? 'success' : 'default'}
          />
        </View>
        <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
          Total acumulado: {overallSummary.totalMinutes} min • Questões:{' '}
          {overallSummary.totalQuestions} ({overallSummary.totalCorrect} acertos)
        </Text>

        {suggestions.map((sug) => (
          <Text key={sug.id} style={[styles.suggestionText, { color: palette.primarySoft }]}>
            • {sug.subjectLabel}: {sug.recommendedMinutes} min — {sug.windowLabel}
          </Text>
        ))}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Pomodoro Configurável"
          subtitle="Cronômetro local de foco"
        />
        <Text style={[styles.timerDisplay, { color: palette.textPrimary }]}>
          {formattedClock}
        </Text>
        <View style={styles.row}>
          <TextInput
            value={pomodoroMinutesInput}
            onChangeText={setPomodoroMinutesInput}
            keyboardType="number-pad"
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
            title="Definir"
            variant="secondary"
            onPress={handleApplyPomodoroDuration}
          />
          <TacticalButton
            palette={palette}
            title={pomodoroRunning ? 'Pausar' : 'Iniciar'}
            onPress={() => setPomodoroRunning((v) => !v)}
          />
        </View>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Registrar Sessão / Questões / Simulado"
          subtitle="Matemática, Português, História, Geografia, Inglês e Redação"
        />
        <View style={styles.chipsRow}>
          {ESA_SUBJECTS.map((subj) => {
            const active = selectedSubject === subj.id;
            return (
              <Pressable
                key={subj.id}
                onPress={() => setSelectedSubject(subj.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceElevated,
                    borderColor: active ? palette.primarySoft : palette.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                  {subj.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.row}>
          <View style={styles.flexOne}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Minutos</Text>
            <TextInput
              value={durationInput}
              onChangeText={setDurationInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Questões</Text>
            <TextInput
              value={questionsInput}
              onChangeText={setQuestionsInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Acertos</Text>
            <TextInput
              value={correctInput}
              onChangeText={setCorrectInput}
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

        <View style={styles.row}>
          <Pressable
            onPress={() => setIsMockExam((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: isMockExam ? palette.primary : palette.surfaceElevated,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: palette.textPrimary }]}>
              {isMockExam ? 'Simulado: Sim' : 'Simulado: Não'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setIsReview((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: isReview ? palette.primary : palette.surfaceElevated,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: palette.textPrimary }]}>
              {isReview ? 'Revisão: Sim' : 'Revisão: Não'}
            </Text>
          </Pressable>
        </View>

        <TextInput
          value={notesInput}
          onChangeText={setNotesInput}
          placeholder="Assunto estudado ou pontos de erro"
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
          title="Salvar Sessão de Estudo"
          onPress={() => {
            void handleSaveSession();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Desempenho por Matéria & Histórico"
          subtitle="Tempo, questões e aproveitamento"
        />
        {ESA_SUBJECTS.map((subj) => {
          const subSessions = sessions.filter((s) => s.subjectId === subj.id);
          const mins = subSessions.reduce((a, b) => a + b.durationMinutes, 0);
          const q = subSessions.reduce((a, b) => a + b.questionsSolved, 0);
          const c = subSessions.reduce((a, b) => a + b.correctAnswers, 0);
          const pct = calculateAccuracyPercentage(q, c);
          return (
            <View key={subj.id} style={styles.rowBetween}>
              <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                {subj.label}
              </Text>
              <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
                {mins} min • {c}/{q} ({pct}%)
              </Text>
            </View>
          );
        })}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Revisões Programadas"
          subtitle="Toque em um item para alternar concluído"
        />
        <TextInput
          value={reviewTopicInput}
          onChangeText={setReviewTopicInput}
          placeholder="Novo tema para revisão (ex.: Crase / Funções)"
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
          title="Agendar Revisão (+3 dias)"
          variant="secondary"
          onPress={() => {
            void handleAddReview();
          }}
        />
        {reviews.map((rev) => (
          <Pressable
            key={rev.id}
            onPress={() => {
              void handleToggleReview(rev);
            }}
          >
            <Text
              style={[
                styles.bodyText,
                {
                  color: rev.completed ? palette.success : palette.textPrimary,
                  textDecorationLine: rev.completed ? 'line-through' : 'none',
                },
              ]}
            >
              • [{rev.subjectId.toUpperCase()}] {rev.topic} (
              {new Date(rev.scheduledDateISO).toLocaleDateString('pt-BR')})
            </Text>
          </Pressable>
        ))}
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
  timerDisplay: {
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 2,
  },
  bodyText: {
    fontSize: 13,
  },
  suggestionText: {
    fontSize: 12,
    lineHeight: 17,
  },
});