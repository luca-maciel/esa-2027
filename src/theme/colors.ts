export type AppThemeMode = 'dark' | 'light';

export interface TacticalPalette {
  background: string;
  surface: string;
  surfaceElevated: string;
  primary: string;
  primarySoft: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
}

export const DARK_PALETTE: TacticalPalette = {
  background: '#10130F',      // Preto principal
  surface: '#20251D',         // Grafite
  surfaceElevated: '#282F24',
  primary: '#596B43',         // Verde-oliva
  primarySoft: '#A3B18A',     // Verde-sálvia
  textPrimary: '#F1F3E9',     // Branco suave
  textSecondary: '#777D72',   // Cinza secundário
  border: '#323A2E',
  success: '#6E8B52',
  warning: '#C9963B',
  danger: '#C84B4B',
};

export const LIGHT_PALETTE: TacticalPalette = {
  background: '#F1F3E9',
  surface: '#FFFFFF',
  surfaceElevated: '#E6EAE0',
  primary: '#596B43',
  primarySoft: '#3F4E2E',
  textPrimary: '#10130F',
  textSecondary: '#5A6156',
  border: '#CFD6C7',
  success: '#4D6B36',
  warning: '#A6741D',
  danger: '#B33939',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;