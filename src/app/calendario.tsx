import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import {
  listCommitments,
  listShiftLogs,
  listStudySessions,
  listWorkoutEntries,
  loadAppSettings,
  upsertCommitment,
} from '../database/db';
import {
  detectWorkCollegeConflicts,
  generateRestWindows,
  generateShiftOccurrences,
} from '../services/scheduleEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AppSettings,
  CalendarCommitment,
  ShiftLogEntry,
  StudySession,
  WorkoutEntry,
} from '../types/domain';

type CalendarViewMode = 'diaria' | 'semanal' | 'mensal';

interface UnifiedCalendarItem {
  id: string;
  dateISO: string;
  category: string;
  title: string;
  isConflict?: boolean;
}

export default function CalendarioScreen() {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('semanal');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [shiftLogs, setShiftLogs] = useState<ShiftLogEntry[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [commitments, setCommitments] = useState<CalendarCommitment[]>([]);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Compromisso Pessoal');

  const loadAll = useCallback(async () => {
    const [s, logs, sessions, wks, comms] = await Promise.all([
      loadAppSettings(),
      listShiftLogs(),
      listStudySessions(),
      listWorkoutEntries(),
      listCommitments(),
    ]);
    setSettings(s);
    setShiftLogs(logs);
    setStudySessions(sessions);
    setWorkouts(wks);
    setCommitments(comms);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const handleAddCommitment = async () => {
    const title = newTitle.trim();
    if (!title) {
      Alert.alert('Título obrigatório', 'Informe o nome do compromisso.');
      return;
    }
    const start = new Date();
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const item: CalendarCommitment = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      startISO: start.toISOString(),
      endISO: end.toISOString(),
      category: newCategory.trim() || 'Pessoal',
      notes: '',
    };
    await upsertCommitment(item);
    setCommitments(await listCommitments());
    setNewTitle('');
  };

  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    if (!settings) return [];
    const now = new Date();
    const horizonDays = viewMode === 'diaria' ? 1 : viewMode === 'semanal' ? 7 : 30;
    const rangeStart = new Date(now);
    rangeStart.setHours(0, 0, 0, 0);
    const rangeEnd = new Date(rangeStart.getTime() + horizonDays * 24 * 60 * 60 * 1000);

    const items: UnifiedCalendarItem[] = [];
    const shifts = generateShiftOccurrences(settings, rangeStart, rangeEnd, shiftLogs);
    const rests = generateRestWindows(shifts, settings.restDurationHours);
    const conflicts = detectWorkCollegeConflicts(settings, shifts);

    for (const s of shifts) {
      items.push({
        id: `sh-${s.startISO}`,
        dateISO: s.startISO,
        category: 'Plantão 12x36',
        title: `Plantão (${new Date(s.startISO).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })}–${new Date(s.plannedEndISO).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })})`,
      });
    }

    for (const r of rests) {
      items.push({
        id: `rs-${r.startISO}`,
        dateISO: r.startISO,
        category: 'Folga 36h',
        title: `Janela de descanso (${r.durationHours}h)`,
      });
    }

    for (const c of conflicts) {
      items.push({
        id: `cf-${c.id}`,
        dateISO: c.shiftStartISO,
        category: 'Conflito',
        title: c.reason,
        isConflict: true,
      });
    }

    // Marca aulas presenciais da faculdade (seg–sex 18:30–22:00) dentro do horizonte
    const cursor = new Date(rangeStart);
    while (cursor <= rangeEnd) {
      const jsDay = cursor.getDay();
      const isoDay = jsDay === 0 ? 7 : jsDay;
      if (settings.collegeDays.includes(isoDay)) {
        const classDate = new Date(cursor);
        classDate.setHours(settings.collegeStartHour, settings.collegeStartMinute, 0, 0);
        items.push({
          id: `fac-${classDate.toISOString()}`,
          dateISO: classDate.toISOString(),
          category: 'Faculdade',
          title: `Aula presencial (${String(settings.collegeStartHour).padStart(2, '0')}:${String(
            settings.collegeStartMinute
          ).padStart(2, '0')}–${String(settings.collegeEndHour).padStart(2, '0')}:${String(
            settings.collegeEndMinute
          ).padStart(2, '0')})`,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const sess of studySessions) {
      items.push({
        id: `st-${sess.id}`,
        dateISO: sess.dateISO,
        category: sess.isMockExam ? 'Simulado ESA' : 'Estudo ESA',
        title: `${sess.subjectId.toUpperCase()} (${sess.durationMinutes} min)`,
      });
    }

    for (const wk of workouts) {
      items.push({
        id: `wk-${wk.id}`,
        dateISO: wk.dateISO,
        category: 'Treino TAF',
        title: `${wk.exerciseId} registrado`,
      });
    }

    for (const cm of commitments) {
      items.push({
        id: `cm-${cm.id}`,
        dateISO: cm.startISO,
        category: cm.category,
        title: cm.title,
      });
    }

    return items.sort(
      (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
    );
  }, [settings, viewMode, shiftLogs, studySessions, workouts, commitments]);

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Calendário Operacional Unificado"
          subtitle="Plantões, folgas, faculdade, estudos, treinos, simulados e compromissos"
        />
        <View style={styles.chipsRow}>
          {(['diaria', 'semanal', 'mensal'] as CalendarViewMode[]).map((mode) => (
            <Pressable
              key={mode}
              onPress={() => setViewMode(mode)}
              style={[
                styles.chip,
                {
                  backgroundColor: viewMode === mode ? palette.primary : palette.surfaceElevated,
                  borderColor: viewMode === mode ? palette.primarySoft : palette.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                {mode.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Novo Compromisso"
          subtitle="Adicione compromissos pessoais ou avaliados no calendário"
        />
        <TextInput
          value={newTitle}
          onChangeText={setNewTitle}
          placeholder="Título do compromisso"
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
        <TextInput
          value={newCategory}
          onChangeText={setNewCategory}
          placeholder="Categoria (ex.: Pessoal, Saúde, Documentação)"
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
          title="Adicionar ao Calendário"
          onPress={() => {
            void handleAddCommitment();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title={`Eventos (${viewMode.toUpperCase()})`}
          subtitle={`Total no período: ${unifiedItems.length}`}
        />
        {unifiedItems.length === 0 ? (
          <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
            Nenhum evento no período selecionado. Cadastre a referência da escala 12x36 ou compromissos.
          </Text>
        ) : (
          unifiedItems.map((item) => (
            <View key={item.id} style={styles.eventRow}>
              <Text
                style={[
                  styles.eventCategory,
                  { color: item.isConflict ? palette.danger : palette.primarySoft },
                ]}
              >
                {new Date(item.dateISO).toLocaleDateString('pt-BR')} • {item.category.toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.bodyText,
                  { color: item.isConflict ? palette.danger : palette.textPrimary },
                ]}
              >
                {item.title}
              </Text>
            </View>
          ))
        )}
      </TacticalCard>
    </TacticalScreen>
  );
}

const styles = StyleSheet.create({
  chipsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 9,
    fontSize: 13,
  },
  eventRow: {
    paddingVertical: 5,
    gap: 2,
  },
  eventCategory: {
    fontSize: 11,
    fontWeight: '700',
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 18,
  },
});