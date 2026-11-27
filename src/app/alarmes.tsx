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
import { REMINDER_CATEGORIES } from '../constants/militaryDefaults';
import {
  deleteAlarmById,
  deleteReminderById,
  listAlarms,
  listReminders,
  loadAppSettings,
  upsertAlarm,
  upsertReminder,
} from '../database/db';
import {
  AlarmCapabilityReport,
  cancelScheduledNotification,
  inspectAlarmCapability,
  requestNotificationPermission,
  scheduleAlarmNotification,
  scheduleRoutineReminder,
} from '../services/alarmService';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import {
  AlarmConfig,
  AlarmKind,
  AppSettings,
  ReminderCategory,
  ReminderConfig,
} from '../types/domain';
import { alarmConfigSchema } from '../utils/validation';

export default function AlarmesScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [alarms, setAlarms] = useState<AlarmConfig[]>([]);
  const [reminders, setReminders] = useState<ReminderConfig[]>([]);
  const [capability, setCapability] = useState<AlarmCapabilityReport | null>(null);

  const [alarmTitle, setAlarmTitle] = useState('Despertar Operacional');
  const [alarmDesc, setAlarmDesc] = useState('');
  const [alarmKind, setAlarmKind] = useState<AlarmKind>('despertador');
  const [alarmHour, setAlarmHour] = useState('5');
  const [alarmMinute, setAlarmMinute] = useState('30');
  const [timerSecondsInput, setTimerSecondsInput] = useState('60');

  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderCategory, setReminderCategory] = useState<ReminderCategory>('beber_agua');
  const [reminderHour, setReminderHour] = useState('9');
  const [reminderMinute, setReminderMinute] = useState('0');

  const loadAlarmAndReminderData = useCallback(async () => {
    const [s, al, rem, cap] = await Promise.all([
      loadAppSettings(),
      listAlarms(),
      listReminders(),
      inspectAlarmCapability(),
    ]);
    setSettings(s);
    setAlarms(al);
    setReminders(rem);
    setCapability(cap);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAlarmAndReminderData();
    }, [loadAlarmAndReminderData])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const handleRequestPerm = async () => {
    const granted = await requestNotificationPermission();
    Alert.alert(
      'Permissões de Notificação',
      granted
        ? 'Permissão concedida no dispositivo.'
        : 'Permissão não concedida. Verifique os ajustes do sistema.'
    );
    setCapability(await inspectAlarmCapability());
  };

  const handleCreateAlarm = async () => {
    const isTimer = alarmKind === 'temporizador';
    const parsed = alarmConfigSchema.safeParse({
      title: alarmTitle,
      description: alarmDesc,
      kind: alarmKind,
      hour: Number(alarmHour),
      minute: Number(alarmMinute),
      timerSeconds: isTimer ? Number(timerSecondsInput) : null,
      weekdays: alarmKind === 'recorrente' ? [2, 3, 4, 5, 6] : [],
      enabled: true,
    });

    if (!parsed.success) {
      Alert.alert('Validação', parsed.error.issues[0]?.message ?? 'Configuração de alarme inválida.');
      return;
    }

    const newAlarm: AlarmConfig = {
      id: `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: parsed.data.title,
      description: parsed.data.description,
      kind: parsed.data.kind,
      hour: parsed.data.hour,
      minute: parsed.data.minute,
      timerSeconds: parsed.data.timerSeconds,
      weekdays: parsed.data.weekdays,
      enabled: true,
      nativeAlarmId: null,
    };

    const scheduledId = await scheduleAlarmNotification(newAlarm);
    newAlarm.nativeAlarmId = scheduledId;
    await upsertAlarm(newAlarm);
    setAlarms(await listAlarms());
    Alert.alert('Alarme salvo', 'Agendamento registrado na base local.');
  };

  const handleToggleAlarm = async (item: AlarmConfig) => {
    const nextEnabled = !item.enabled;
    if (!nextEnabled && item.nativeAlarmId) {
      await cancelScheduledNotification(item.nativeAlarmId);
    }
    const nextId = nextEnabled ? await scheduleAlarmNotification({ ...item, enabled: true }) : null;
    await upsertAlarm({ ...item, enabled: nextEnabled, nativeAlarmId: nextId });
    setAlarms(await listAlarms());
  };

  const handleDeleteAlarm = async (id: string, nativeAlarmId: string | null) => {
    await cancelScheduledNotification(nativeAlarmId);
    await deleteAlarmById(id);
    setAlarms(await listAlarms());
  };

  const handleCreateReminder = async () => {
    const title = reminderTitle.trim();
    if (!title) {
      Alert.alert('Título obrigatório', 'Informe o texto do lembrete.');
      return;
    }
    const h = Number(reminderHour);
    const m = Number(reminderMinute);
    if (Number.isNaN(h) || h < 0 || h > 23 || Number.isNaN(m) || m < 0 || m > 59) {
      Alert.alert('Horário inválido', 'Use hora entre 0–23 e minuto entre 0–59.');
      return;
    }

    const item: ReminderConfig = {
      id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      category: reminderCategory,
      hour: h,
      minute: m,
      weekdays: [],
      enabled: true,
    };

    await scheduleRoutineReminder(item);
    await upsertReminder(item);
    setReminders(await listReminders());
    setReminderTitle('');
  };

  const handleDeleteReminder = async (id: string) => {
    await deleteReminderById(id);
    setReminders(await listReminders());
  };

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette} alertBorder>
        <View style={styles.rowBetween}>
          <SectionHeader
            palette={palette}
            title="Diagnóstico de Alarmes & AlarmKit"
            subtitle="Transparência técnica para iPhone 15 e EAS Build"
          />
          <StatusPill
            palette={palette}
            label={capability?.hasNativeAlarmKitModule ? 'Módulo Nativo' : 'Fallback Notif.'}
            tone={capability?.hasNativeAlarmKitModule ? 'success' : 'warning'}
          />
        </View>
        <Text style={[styles.noticeText, { color: palette.textPrimary }]}>
          {capability?.honestNotice ?? 'Verificando capacidades do dispositivo...'}
        </Text>
        <TacticalButton
          palette={palette}
          title="Solicitar / Verificar Permissão"
          variant="secondary"
          onPress={() => {
            void handleRequestPerm();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Novo Alarme / Temporizador"
          subtitle="Despertador, recorrente ou temporizador"
        />
        <View style={styles.chipsRow}>
          {(['despertador', 'recorrente', 'temporizador'] as AlarmKind[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => setAlarmKind(k)}
              style={[
                styles.chip,
                {
                  backgroundColor: alarmKind === k ? palette.primary : palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: palette.textPrimary }]}>{k.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={alarmTitle}
          onChangeText={setAlarmTitle}
          placeholder="Título do alarme"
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
          value={alarmDesc}
          onChangeText={setAlarmDesc}
          placeholder="Descrição (opcional)"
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

        {alarmKind === 'temporizador' ? (
          <TextInput
            value={timerSecondsInput}
            onChangeText={setTimerSecondsInput}
            keyboardType="number-pad"
            placeholder="Duração em segundos"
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
        ) : (
          <View style={styles.row}>
            <View style={styles.flexOne}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Hora (0–23)</Text>
              <TextInput
                value={alarmHour}
                onChangeText={setAlarmHour}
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
              <Text style={[styles.label, { color: palette.textSecondary }]}>Minuto (0–59)</Text>
              <TextInput
                value={alarmMinute}
                onChangeText={setAlarmMinute}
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
        )}

        <TacticalButton
          palette={palette}
          title="Salvar Alarme"
          onPress={() => {
            void handleCreateAlarm();
          }}
        />

        {alarms.map((al) => (
          <View key={al.id} style={styles.itemRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                {String(al.hour).padStart(2, '0')}:{String(al.minute).padStart(2, '0')} —{' '}
                {al.title} ({al.kind})
              </Text>
              <Text style={[styles.subText, { color: palette.textSecondary }]}>
                Status: {al.enabled ? 'Ativo' : 'Desativado'}
              </Text>
            </View>
            <TacticalButton
              palette={palette}
              title={al.enabled ? 'Desativar' : 'Ativar'}
              variant="secondary"
              onPress={() => {
                void handleToggleAlarm(al);
              }}
            />
            <TacticalButton
              palette={palette}
              title="Excluir"
              variant="danger"
              onPress={() => {
                void handleDeleteAlarm(al.id, al.nativeAlarmId);
              }}
            />
          </View>
        ))}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Lembretes Configuráveis"
          subtitle="Estudar, treinar, água, alimentação, revisão, faculdade, compromissos e descanso"
        />
        <View style={styles.chipsRow}>
          {REMINDER_CATEGORIES.map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => setReminderCategory(cat.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: reminderCategory === cat.id ? palette.primary : palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: palette.textPrimary }]}>{cat.label}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={reminderTitle}
          onChangeText={setReminderTitle}
          placeholder="Ex.: Tomar 500ml de água"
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Hora</Text>
            <TextInput
              value={reminderHour}
              onChangeText={setReminderHour}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Minuto</Text>
            <TextInput
              value={reminderMinute}
              onChangeText={setReminderMinute}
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
          title="Adicionar Lembrete"
          onPress={() => {
            void handleCreateReminder();
          }}
        />

        {reminders.map((rem) => (
          <View key={rem.id} style={styles.itemRow}>
            <Text style={[styles.bodyText, styles.flexOne, { color: palette.textPrimary }]}>
              {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')} •{' '}
              {rem.title}
            </Text>
            <TacticalButton
              palette={palette}
              title="Excluir"
              variant="danger"
              onPress={() => {
                void handleDeleteReminder(rem.id);
              }}
            />
          </View>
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
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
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
  noticeText: {
    fontSize: 12,
    lineHeight: 18,
  },
  bodyText: {
    fontSize: 13,
  },
  subText: {
    fontSize: 11,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: 4,
  },
});