import React, { useCallback, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack, useFocusEffect } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadAppSettings } from '../database/db';
import { DARK_PALETTE, LIGHT_PALETTE } from '../theme/colors';
import { AppSettings } from '../types/domain';

export default function RootLayout() {
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const syncTheme = useCallback(async () => {
    try {
      const loaded = await loadAppSettings();
      setSettings(loaded);
    } catch {
      // Mantém o tema padrão escuro em caso de leitura inicial
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void syncTheme();
    }, [syncTheme])
  );

  const isLight = settings?.themeMode === 'light';
  const palette = isLight ? LIGHT_PALETTE : DARK_PALETTE;

  return (
    <SafeAreaProvider>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: palette.surface,
          },
          headerTintColor: palette.textPrimary,
          headerTitleStyle: {
            fontWeight: '700',
          },
          contentStyle: {
            backgroundColor: palette.background,
          },
        }}
      >
        <Stack.Screen
          name="index"
          options={{ title: 'ESA 2027 • Painel Operacional' }}
        />
        <Stack.Screen
          name="escala"
          options={{ title: 'Escala 12x36 & Conflitos' }}
        />
        <Stack.Screen
          name="faculdade"
          options={{ title: 'Faculdade (18:30–22:00)' }}
        />
        <Stack.Screen
          name="calendario"
          options={{ title: 'Calendário Unificado' }}
        />
        <Stack.Screen
          name="estudos"
          options={{ title: 'Estudos ESA' }}
        />
        <Stack.Screen
          name="taf"
          options={{ title: 'Preparação Física & TAF' }}
        />
        <Stack.Screen
          name="alarmes"
          options={{ title: 'Alarmes, Notificações & Lembretes' }}
        />
        <Stack.Screen
          name="relatorios"
          options={{ title: 'Relatórios, Ajustes & Backup' }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}