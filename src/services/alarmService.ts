import * as Notifications from 'expo-notifications';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import { AlarmConfig, ReminderConfig } from '../types/domain';

export interface AlarmCapabilityReport {
  platform: string;
  hasNativeAlarmKitModule: boolean;
  engineInUse: 'alarmkit_native_module' | 'expo_notifications_fallback' | 'unsupported_platform';
  honestNotice: string;
}

interface NativeAlarmKitBridge {
  isAvailableAsync?: () => Promise<boolean>;
  requestAuthorizationAsync?: () => Promise<string>;
}

const nativeAlarmKit =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<NativeAlarmKitBridge>('EsaAlarmKit')
    : null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function inspectAlarmCapability(): Promise<AlarmCapabilityReport> {
  if (Platform.OS !== 'ios') {
    return {
      platform: Platform.OS,
      hasNativeAlarmKitModule: false,
      engineInUse: 'unsupported_platform',
      honestNotice: 'Este projeto é focado em iPhone/iOS. Recursos nativos de alarme do iOS não estão ativos fora do iOS.',
    };
  }

  let nativeAvailable = false;
  if (nativeAlarmKit?.isAvailableAsync) {
    try {
      nativeAvailable = await nativeAlarmKit.isAvailableAsync();
    } catch {
      nativeAvailable = false;
    }
  }

  if (nativeAvailable) {
    return {
      platform: 'ios',
      hasNativeAlarmKitModule: true,
      engineInUse: 'alarmkit_native_module',
      honestNotice:
        'Módulo nativo EsaAlarmKit detectado. O funcionamento real no seu iPhone 15 depende da versão do iOS instalada e de teste prático no aparelho após build nativo (EAS).',
    };
  }

  return {
    platform: 'ios',
    hasNativeAlarmKitModule: false,
    engineInUse: 'expo_notifications_fallback',
    honestNotice:
      'Módulo nativo AlarmKit não está ativo neste ambiente (ex.: Expo Go ou build sem módulo Swift). As notificações locais via expo-notifications NÃO equivalem a um despertador nativo do sistema e o comportamento real exige teste no iPhone 15.',
  };
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowSound: true,
      allowBadge: true,
    },
  });

  return Boolean(requested.granted);
}

export async function scheduleAlarmNotification(alarm: AlarmConfig): Promise<string | null> {
  if (!alarm.enabled || Platform.OS === 'web') {
    return null;
  }

  const allowed = await requestNotificationPermission();
  if (!allowed) {
    return null;
  }

  if (alarm.kind === 'temporizador' && alarm.timerSeconds && alarm.timerSeconds > 0) {
    return Notifications.scheduleNotificationAsync({
      content: {
        title: `TEMPORIZADOR • ${alarm.title}`,
        body: alarm.description || 'Tempo concluído no ESA 2027.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: alarm.timerSeconds,
        repeats: false,
      },
    });
  }

  if (alarm.kind === 'recorrente' && alarm.weekdays.length > 0) {
    // Agenda para o primeiro dia configurado como identificador principal e mantém consistência
    const weekday = alarm.weekdays[0];
    return Notifications.scheduleNotificationAsync({
      content: {
        title: `ALARME RECORRENTE • ${alarm.title}`,
        body: alarm.description || 'Horário programado no ESA 2027.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour: alarm.hour,
        minute: alarm.minute,
      },
    });
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: `DESPERTADOR • ${alarm.title}`,
      body: alarm.description || 'Alerta operacional ESA 2027.',
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: alarm.hour,
      minute: alarm.minute,
    },
  });
}

export async function cancelScheduledNotification(notificationId: string | null): Promise<void> {
  if (!notificationId || Platform.OS === 'web') {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignora caso o identificador já tenha sido disparado ou removido pelo sistema
  }
}

export async function scheduleRoutineReminder(reminder: ReminderConfig): Promise<string | null> {
  if (!reminder.enabled || Platform.OS === 'web') {
    return null;
  }

  const allowed = await requestNotificationPermission();
  if (!allowed) {
    return null;
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: `LEMBRETE • ${reminder.title}`,
      body: `Categoria: ${reminder.category.replace('_', ' ')}`,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: reminder.hour,
      minute: reminder.minute,
    },
  });
}