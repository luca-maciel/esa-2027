import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  StatusPill,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import {
  insertAttendanceRecord,
  insertCollegeSubject,
  listAcademicDeadlines,
  listAttendanceRecords,
  listCollegeSubjects,
  listShiftLogs,
  loadAppSettings,
  upsertAcademicDeadline,
} from '../database/db';
import {
  detectWorkCollegeConflicts,
  generateShiftOccurrences,
} from '../services/scheduleEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AcademicDeadline,
  AcademicTaskType,
  AppSettings,
  AttendanceStatus,
  CollegeAttendanceRecord,
  CollegeSubject,
  ShiftLogEntry,
} from '../types/domain';

const WEEKDAYS_MON_FRI = [
  { day: 1, label: 'Seg' },
  { day: 2, label: 'Ter' },
  { day: 3, label: 'Qua' },
  { day: 4, label: 'Qui' },
  { day: 5, label: 'Sex' },
];

export default function FaculdadeScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [subjects, setSubjects] = useState<CollegeSubject[]>([]);
  const [attendance, setAttendance] = useState<CollegeAttendanceRecord[]>([]);
  const [deadlines, setDeadlines] = useState<AcademicDeadline[]>([]);
  const [shiftLogs, setShiftLogs] = useState<ShiftLogEntry[]>([]);

  const [subjectNameInput, setSubjectNameInput] = useState('');
  const [selectedWeekday, setSelectedWeekday] = useState<number>(1);
  const [deadlineTitleInput, setDeadlineTitleInput] = useState('');
  const [deadlineSubjectInput, setDeadlineSubjectInput] = useState('');
  const [deadlineType, setDeadlineType] = useState<AcademicTaskType>('prova');
  const [lateMinutesInput, setLateMinutesInput] = useState('0');

  const loadAcademicData = useCallback(async () => {
    const [s, subs, att, dl, logs] = await Promise.all([
      loadAppSettings(),
      listCollegeSubjects(),
      listAttendanceRecords(),
      listAcademicDeadlines(),
      listShiftLogs(),
    ]);
    setSettings(s);
    setSubjects(subs);
    setAttendance(att);
    setDeadlines(dl);
    setShiftLogs(logs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAcademicData();
    }, [loadAcademicData])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const conflicts = useMemo(() => {
    if (!settings) return [];
    const now = new Date();
    const horizon = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);
    const shifts = generateShiftOccurrences(settings, now, horizon, shiftLogs);
    return detectWorkCollegeConflicts(settings, shifts);
  }, [settings, shiftLogs]);

  const handleAddSubject = async () => {
    const name = subjectNameInput.trim();
    if (!name) {
      Alert.alert('Disciplina obrigatória', 'Digite o nome da disciplina da faculdade.');
      return;
    }
    const newSubject: CollegeSubject = {
      id: `subj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      weekday: selectedWeekday,
      startTime: '18:30',
      endTime: '22:00',
    };
    await insertCollegeSubject(newSubject);
    setSubjects(await listCollegeSubjects());
    setSubjectNameInput('');
  };

  const handleRecordAttendance = async (status: AttendanceStatus) => {
    const lateMins = status === 'atraso' ? Number(lateMinutesInput) || 10 : 0;
    const record: CollegeAttendanceRecord = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dateISO: new Date().toISOString(),
      subjectId: subjects[0]?.id ?? 'geral-noturno',
      status,
      lateMinutes: lateMins,
      notes: status === 'atraso' ? `Atraso de ${lateMins} min` : '',
    };
    await insertAttendanceRecord(record);
    setAttendance(await listAttendanceRecords());
  };

  const handleAddDeadline = async () => {
    const title = deadlineTitleInput.trim();
    if (!title) {
      Alert.alert('Título obrigatório', 'Informe o título da prova, trabalho ou prazo.');
      return;
    }
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const item: AcademicDeadline = {
      id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      subjectName: deadlineSubjectInput.trim() || 'Disciplina Presencial',
      taskType: deadlineType,
      dueDateISO: nextWeek,
      completed: false,
    };
    await upsertAcademicDeadline(item);
    setDeadlines(await listAcademicDeadlines());
    setDeadlineTitleInput('');
    setDeadlineSubjectInput('');
  };

  const toggleDeadlineCompleted = async (item: AcademicDeadline) => {
    await upsertAcademicDeadline({ ...item, completed: !item.completed });
    setDeadlines(await listAcademicDeadlines());
  };

  const absencesCount = attendance.filter((a) => a.status === 'falta').length;
  const presencesCount = attendance.filter((a) => a.status === 'presente').length;
  const latesCount = attendance.filter((a) => a.status === 'atraso').length;

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette} alertBorder={conflicts.length > 0}>
        <View style={styles.rowBetween}>
          <SectionHeader
            palette={palette}
            title="Faculdade Presencial (18:30–22:00)"
            subtitle="Segunda a sexta • Sem flexibilização de troca ou atraso"
          />
          <StatusPill
            palette={palette}
            label={`${presencesCount}P / ${latesCount}A / ${absencesCount}F`}
            tone={conflicts.length > 0 ? 'danger' : 'success'}
          />
        </View>
        {conflicts.length > 0 ? (
          <Text style={[styles.alertText, { color: palette.danger }]}>
            Conflito ativo com escala 12x36: {conflicts[0].reason}
          </Text>
        ) : null}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Disciplinas & Dias de Aula"
          subtitle="Horário padrão noturno: 18:30 às 22:00"
        />
        <View style={styles.chipsRow}>
          {WEEKDAYS_MON_FRI.map((w) => {
            const active = selectedWeekday === w.day;
            return (
              <Pressable
                key={w.day}
                onPress={() => setSelectedWeekday(w.day)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceElevated,
                    borderColor: active ? palette.primarySoft : palette.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                  {w.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={subjectNameInput}
          onChangeText={setSubjectNameInput}
          placeholder="Nome da disciplina"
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
          title="Adicionar Disciplina"
          onPress={() => {
            void handleAddSubject();
          }}
        />

        {subjects.map((sub) => (
          <Text key={sub.id} style={[styles.bodyText, { color: palette.textPrimary }]}>
            • {WEEKDAYS_MON_FRI.find((d) => d.day === sub.weekday)?.label ?? 'Dia'} ({sub.startTime}–
            {sub.endTime}): {sub.name}
          </Text>
        ))}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Frequência, Atrasos e Faltas"
          subtitle="Registre o comparecimento do dia"
        />
        <TextInput
          value={lateMinutesInput}
          onChangeText={setLateMinutesInput}
          keyboardType="number-pad"
          placeholder="Minutos de atraso (se aplicável)"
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
        <View style={styles.row}>
          <View style={styles.flexOne}>
            <TacticalButton
              palette={palette}
              title="Presença"
              onPress={() => {
                void handleRecordAttendance('presente');
              }}
            />
          </View>
          <View style={styles.flexOne}>
            <TacticalButton
              palette={palette}
              title="Atraso"
              variant="secondary"
              onPress={() => {
                void handleRecordAttendance('atraso');
              }}
            />
          </View>
          <View style={styles.flexOne}>
            <TacticalButton
              palette={palette}
              title="Falta"
              variant="danger"
              onPress={() => {
                void handleRecordAttendance('falta');
              }}
            />
          </View>
        </View>
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Provas, Trabalhos e Prazos"
          subtitle="Acompanhamento acadêmico até conclusão em 2027"
        />
        <View style={styles.chipsRow}>
          {(['prova', 'trabalho', 'prazo'] as AcademicTaskType[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setDeadlineType(t)}
              style={[
                styles.chip,
                {
                  backgroundColor: deadlineType === t ? palette.primary : palette.surfaceElevated,
                  borderColor: deadlineType === t ? palette.primarySoft : palette.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: palette.textPrimary }]}>
                {t.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={deadlineTitleInput}
          onChangeText={setDeadlineTitleInput}
          placeholder="Descrição (ex.: Prova de Sistemas Distribuídos)"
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
          value={deadlineSubjectInput}
          onChangeText={setDeadlineSubjectInput}
          placeholder="Disciplina relacionada"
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
          title="Salvar Prova / Trabalho / Prazo"
          onPress={() => {
            void handleAddDeadline();
          }}
        />

        {deadlines.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => {
              void toggleDeadlineCompleted(item);
            }}
            style={styles.deadlineRow}
          >
            <Text
              style={[
                styles.bodyText,
                {
                  color: item.completed ? palette.success : palette.textPrimary,
                  textDecorationLine: item.completed ? 'line-through' : 'none',
                },
              ]}
            >
              [{item.taskType.toUpperCase()}] {item.title} — {item.subjectName}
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
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 9,
    fontSize: 13,
  },
  bodyText: {
    fontSize: 13,
  },
  alertText: {
    fontSize: 12,
    fontWeight: '600',
  },
  deadlineRow: {
    paddingVertical: 4,
  },
});