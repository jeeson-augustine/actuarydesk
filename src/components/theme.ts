import { createContext, useContext } from 'react';

export interface Palette {
  dark: boolean;
  bg: string;
  card: string;
  cardAlt: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  danger: string;
  dangerText: string;
  up: string;
  down: string;
  border: string;
  grid: string;
  series: string[];
}

/** Dark palette (default). */
export const DARK: Palette = {
  dark: true,
  bg: '#0B1220',
  card: '#131C2E',
  cardAlt: '#1B2740',
  text: '#E8EEF8',
  muted: '#8A9AB5',
  accent: '#2DD4BF',
  accentText: '#04201C',
  danger: '#F87171',
  dangerText: '#1A0606',
  up: '#34D399',
  down: '#F87171',
  border: '#24324D',
  grid: '#1F2B44',
  series: ['#2DD4BF', '#FBBF24', '#A78BFA', '#34D399', '#F472B6', '#FB923C'],
};

export const LIGHT: Palette = {
  dark: false,
  bg: '#F4F6FA',
  card: '#FFFFFF',
  cardAlt: '#EEF2F8',
  text: '#0B1220',
  muted: '#5B6B85',
  accent: '#0F766E',
  accentText: '#FFFFFF',
  danger: '#B91C1C',
  dangerText: '#FFFFFF',
  up: '#047857',
  down: '#B91C1C',
  border: '#D5DCE8',
  grid: '#E3E8F0',
  series: ['#0F766E', '#B45309', '#6D28D9', '#047857', '#BE185D', '#C2410C'],
};

export const ThemeContext = createContext<Palette>(DARK);
export const useTheme = () => useContext(ThemeContext);
