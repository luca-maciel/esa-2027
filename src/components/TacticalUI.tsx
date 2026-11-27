import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RADIUS, SPACING, TacticalPalette } from '../theme/colors';

interface TacticalScreenProps {
  palette: TacticalPalette;
  children: React.ReactNode;
  scrollable?: boolean;
}

export function TacticalScreen({
  palette,
  children,
  scrollable = true,
}: TacticalScreenProps) {
  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.background }]}
      edges={['top', 'left', 'right']}
    >
      {scrollable ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fixedContent}>{children}</View>
      )}
    </SafeAreaView>
  );
}

interface TacticalCardProps {
  palette: TacticalPalette;
  children: React.ReactNode;
  style?: ViewStyle;
  alertBorder?: boolean;
}

export function TacticalCard({
  palette,
  children,
  style,
  alertBorder = false,
}: TacticalCardProps) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: alertBorder ? palette.danger : palette.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface SectionHeaderProps {
  palette: TacticalPalette;
  title: string;
  subtitle?: string;
}

export function SectionHeader({ palette, title, subtitle }: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        {title.toUpperCase()}
      </Text>
      {subtitle ? (
        <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

interface StatusPillProps {
  palette: TacticalPalette;
  label: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

export function StatusPill({
  palette,
  label,
  tone = 'default',
}: StatusPillProps) {
  const colorMap = {
    default: palette.primarySoft,
    success: palette.success,
    warning: palette.warning,
    danger: palette.danger,
  };
  const activeColor = colorMap[tone];

  return (
    <View
      style={[
        styles.pill,
        {
          borderColor: activeColor,
          backgroundColor: `${activeColor}22`,
        },
      ]}
    >
      <Text style={[styles.pillText, { color: activeColor }]}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

interface TacticalButtonProps {
  palette: TacticalPalette;
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
}

export function TacticalButton({
  palette,
  title,
  onPress,
  variant = 'primary',
}: TacticalButtonProps) {
  const bg =
    variant === 'primary'
      ? palette.primary
      : variant === 'danger'
      ? palette.danger
      : palette.surfaceElevated;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? palette.border : bg,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xl * 2,
  },
  fixedContent: {
    flex: 1,
    padding: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sectionHeader: {
    gap: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sectionSubtitle: {
    fontSize: 12,
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  button: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#F1F3E9',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});