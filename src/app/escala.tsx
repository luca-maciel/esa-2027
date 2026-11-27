import React, { useCallback, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  SectionHeader,
  StatusPill,
  TacticalButton,
  TacticalCard,
  TacticalScreen,
} from '../components/TacticalUI';
import {
  insertShiftLog,
  listShiftLogs,
  loadAppSettings,
  saveAppSettings,
} from '../database/db';
import {
  detectWorkCollegeConflicts,
  generateRestWindows,
  generateShiftOccurrences,
  getCurrentWorkStatus,
} from '../services/scheduleEngine';
import { DARK_PALETTE, LIGHT_PALETTE, RADIUS, SPACING } from '../theme/colors';
import { AppSettings, ShiftLogEntry } from '../types/domain';

function createSimpleId(): string {
  return `shift-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function EscalaScreen() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [shiftLogs, setShiftLogs] = useState<ShiftLogEntry[]>([]);

  // Campos de data/hora de referência (formato ISO local simplificado para edição rápida no celular)
  const [refDateInput, setRefDateInput] = useState('');
  const [shiftStartHourInput, setShiftStartHourInput] = useState('7');
  const [shiftStartMinuteInput, setShiftStartMinuteInput] = useState('0');
  const [shiftDurationInput, setShiftDurationInput] = useState('12');
  const [restDurationInput, setRestDurationInput] = useState('36');

  // Registro real de saída e atraso do rendeiro
  const [delayMinutesInput, setDelayMinutesInput] = useState('0');
  const [actualEndTimeInput, setActualEndTimeInput] = useState('19:00');
  const [shiftNotesInput, setShiftNotesInput] = useState('');

  const loadData = useCallback(async () => {
    const [loadedSettings, loadedLogs] = await Promise.all([
      loadAppSettings(),
      listShiftLogs(),
    ]);
    setSettings(loadedSettings);
    setShiftLogs(loadedLogs);
    setRefDateInput(
      loadedSettings.referenceShiftStartISO
        ? loadedSettings.referenceShiftStartISO.slice(0, 16)
        : ''
    );
    setShiftStartHourInput(String(loadedSettings.shiftStartHour));
    setShiftStartMinuteInput(String(loadedSettings.shiftStartMinute));
    setShiftDurationInput(String(loadedSettings.shiftDurationHours));
    setRestDurationInput(String(loadedSettings.restDurationHours));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const palette = settings?.themeMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const handleSaveScaleConfig = async () => {
    if (!settings) return;
    const trimmedRef = refDateInput.trim();
    if (!trimmedRef) {
      Alert.alert(
        'Data de referência obrigatória',
        'Informe uma data/hora inicial (ex.: 2027-02-01T07:00) para calcular a escala 12x36.'
      );
      return;
    }

    const parsedDate = new Date(trimmedRef);
    if (Number.isNaN(parsedDate.getTime())) {
      Alert.alert(
        'Formato inválido',
        'Use o formato AAAA-MM-DDTHH:MM (ex.: 2027-02-01T07:00).'
      );
      return;
    }

    const startHour = Number(shiftStartHourInput);
    const startMinute = Number(shiftStartMinuteInput);
    const shiftHours = Number(shiftDurationInput);
    const restHours = Number(restDurationInput);

    if (
      Number.isNaN(startHour) ||
      startHour < 0 ||
      startHour > 23 ||
      Number.isNaN(startMinute) ||
      startMinute < 0 ||
      startMinute > 59 ||
      Number.isNaN(shiftHours) ||
      shiftHours < 1 ||
      Number.isNaN(restHours) ||
      restHours < 1
    ) {
      Alert.alert('Valores inválidos', 'Verifique horas, minutos e durações do ciclo.');
      return;
    }

    const updated: AppSettings = {
      ...settings,
      referenceShiftStartISO: parsedDate.toISOString(),
      shiftStartHour: startHour,
      shiftStartMinute: startMinute,
      shiftDurationHours: shiftHours,
      restDurationHours: restHours,
    };

    await saveAppSettings(updated);
    setSettings(updated);
    Alert.alert('Escala salva', 'Ciclo 12x36 atualizado na base local SQLite.');
  };

  const handleSaveShiftLog = async () => {
    if (!settings) return;
    const delay = Number(delayMinutesInput);
    if (Number.isNaN(delay) || delay < 0) {
      Alert.alert('Atraso inválido', 'Informe 0 ou mais minutos de atraso do rendeiro.');
      return;
    }

    const now = new Date();
    const plannedStart = new Date(now);
    plannedStart.setHours(settings.shiftStartHour, settings.shiftStartMinute, 0, 0);

    const plannedEnd = new Date(
      plannedStart.getTime() + settings.shiftDurationHours * 60 * 60 * 1000
    );

    let actualEndISO: string | null = null;
    const trimmedActual = actualEndTimeInput.trim();
    if (trimmedActual) {
      const parts = trimmedActual.split(':').map(Number);
      if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        const actualDate = new Date(plannedEnd);
        actualDate.setHours(parts[0], parts[1], 0, 0);
        if (actualDate.getTime() < plannedStart.getTime()) {
          actualDate.setDate(actualDate.getDate() + 1);
        }
        actualEndISO = actualDate.toISOString();
      }
    }

    if (!actualEndISO && delay > 0) {
      actualEndISO = new Date(plannedEnd.getTime() + delay * 60 * 1000).toISOString();
    }

    const entry: ShiftLogEntry = {
      id: createSimpleId(),
      shiftDateISO: now.toISOString(),
      plannedStartISO: plannedStart.toISOString(),
      plannedEndISO: plannedEnd.toISOString(),
      actualEndISO,
      delayMinutes: delay,
      notes: shiftNotesInput.trim(),
    };

    await insertShiftLog(entry);
    const updatedLogs = await listShiftLogs();
    setShiftLogs(updatedLogs);
    setShiftNotesInput('');
    Alert.alert('Registro salvo', 'Saída real e atraso do rendeiro gravados no histórico.');
  };

  const workStatus = useMemo(() => {
    if (!settings) return null;
    return getCurrentWorkStatus(settings, new Date(), shiftLogs);
  }, [settings, shiftLogs]);

  const upcomingShifts = useMemo(() => {
    if (!settings) return [];
    const now = new Date();
    const future = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);
    return generateShiftOccurrences(settings, now, future, shiftLogs);
  }, [settings, shiftLogs]);

  const restWindows = useMemo(() => {
    if (!settings) return [];
    return generateRestWindows(upcomingShifts, settings.restDurationHours);
  }, [settings, upcomingShifts]);

  const conflicts = useMemo(() => {
    if (!settings) return [];
    return detectWorkCollegeConflicts(settings, upcomingShifts);
  }, [settings, upcomingShifts]);

  return (
    <TacticalScreen palette={palette}>
      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Escala 12x36 (48h de Ciclo)"
          subtitle="12h de trabalho + 36h de descanso • Sem presunção sem data de referência"
        />
        <StatusPill
          palette={palette}
          label={workStatus?.label ?? 'Aguardando'}
          tone={
            workStatus?.status === 'sem_escala_configurada'
              ? 'warning'
              : workStatus?.status === 'em_folga_36h'
              ? 'success'
              : 'default'
          }
        />

        <Text style={[styles.label, { color: palette.textSecondary }]}>
          Data/Hora de Referência (AAAA-MM-DDTHH:MM)
        </Text>
        <TextInput
          value={refDateInput}
          onChangeText={setRefDateInput}
          placeholder="Ex.: 2027-02-01T07:00"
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Entrada (h)</Text>
            <TextInput
              value={shiftStartHourInput}
              onChangeText={setShiftStartHourInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Entrada (min)</Text>
            <TextInput
              value={shiftStartMinuteInput}
              onChangeText={setShiftStartMinuteInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Plantão (h)</Text>
            <TextInput
              value={shiftDurationInput}
              onChangeText={setShiftDurationInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Folga (h)</Text>
            <TextInput
              value={restDurationInput}
              onChangeText={setRestDurationInput}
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
          title="Salvar Configuração da Escala 12x36"
          onPress={() => {
            void handleSaveScaleConfig();
          }}
        />
      </TacticalCard>

      {conflicts.length > 0 ? (
        <TacticalCard palette={palette} alertBorder>
          <SectionHeader
            palette={palette}
            title="Conflitos Detectados com Faculdade"
            subtitle="Faculdade seg–sex 18:30–22:00 • Exibido sem alteração automática"
          />
          {conflicts.map((c) => (
            <Text key={c.id} style={[styles.conflictText, { color: palette.danger }]}>
              • {c.reason}
            </Text>
          ))}
        </TacticalCard>
      ) : null}

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Saída Real e Atraso do Rendeiro"
          subtitle="Registre quando o rendeiro atrasar para aguardar saída do plantão"
        />
        <View style={styles.row}>
          <View style={styles.flexOne}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Atraso (min)</Text>
            <TextInput
              value={delayMinutesInput}
              onChangeText={setDelayMinutesInput}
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
            <Text style={[styles.label, { color: palette.textSecondary }]}>Saída real (HH:MM)</Text>
            <TextInput
              value={actualEndTimeInput}
              onChangeText={setActualEndTimeInput}
              placeholder="19:20"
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
          </View>
        </View>

        <TextInput
          value={shiftNotesInput}
          onChangeText={setShiftNotesInput}
          placeholder="Observação sobre atraso ou ocorrência do plantão"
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
          title="Registrar Saída / Atraso"
          onPress={() => {
            void handleSaveShiftLog();
          }}
        />
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Próximos Plantões e Janelas de Folga (36h)"
          subtitle={`Plantões futuros: ${upcomingShifts.length} • Folgas mapeadas: ${restWindows.length}`}
        />
        {upcomingShifts.length === 0 ? (
          <Text style={[styles.infoText, { color: palette.textSecondary }]}>
            Cadastre uma data de referência acima para gerar os plantões e folgas de 36h.
          </Text>
        ) : (
          upcomingShifts.slice(0, 6).map((s, idx) => (
            <View key={s.startISO} style={styles.listRow}>
              <Text style={[styles.infoText, { color: palette.textPrimary }]}>
                Plantão:{' '}
                {new Date(s.startISO).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                →{' '}
                {new Date(s.plannedEndISO).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
              <Text style={[styles.subInfo, { color: palette.primarySoft }]}>
                Folga 36h até{' '}
                {new Date(restWindows[idx]?.endISO ?? s.restEndISO).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          ))
        )}
      </TacticalCard>

      <TacticalCard palette={palette}>
        <SectionHeader
          palette={palette}
          title="Histórico de Plantões e Atrasos"
          subtitle={`Total registrado: ${shiftLogs.length}`}
        />
        {shiftLogs.slice(0, 5).map((log) => (
          <Text key={log.id} style={[styles.infoText, { color: palette.textSecondary }]}>
            • {new Date(log.shiftDateISO).toLocaleDateString('pt-BR')} — Atraso rendeiro:{' '}
            {log.delayMinutes} min {log.notes ? `(${log.notes})` : ''}
          </Text>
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
  conflictText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  listRow: {
    paddingVertical: 4,
    gap: 2,
  },
  infoText: {
    fontSize: 13,
  },
  subInfo: {
    fontSize: 12,
  },
});