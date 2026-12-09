import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LifeTable } from '../actuarial/lifetable';

export type Row = [string, string];

/** A multi-column table attached to a result (schedules, triangles, commutation columns). */
export interface ResultTable {
  headers: string[];
  rows: string[][];
}

export interface SavedCalc {
  id: string;
  screen: string;
  tool: string;
  title: string;
  inputs: Record<string, string>;
  rows: Row[];
  savedAt: string;
  note?: string;
  table?: ResultTable;
}

export interface Settings {
  theme: 'dark' | 'light' | 'system';
  lock: boolean;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', lock: false };

const SAVED = 'actuarydesk.saved.v1';
const SETTINGS = 'actuarydesk.settings.v1';
const TABLES = 'actuarydesk.tables.v1';

export async function loadSaved(): Promise<SavedCalc[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED);
    return raw ? (JSON.parse(raw) as SavedCalc[]) : [];
  } catch {
    return [];
  }
}

export async function storeSaved(items: SavedCalc[]): Promise<void> {
  await AsyncStorage.setItem(SAVED, JSON.stringify(items.slice(0, 500)));
}

export async function addSaved(item: Omit<SavedCalc, 'id' | 'savedAt'>): Promise<SavedCalc[]> {
  const items = await loadSaved();
  const full: SavedCalc = { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: new Date().toISOString() };
  const next = [full, ...items];
  await storeSaved(next);
  return next;
}

export async function removeSaved(id: string): Promise<SavedCalc[]> {
  const next = (await loadSaved()).filter((s) => s.id !== id);
  await storeSaved(next);
  return next;
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function storeSettings(s: Settings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS, JSON.stringify(s));
}

/** Life tables the user imported or built. */
export async function loadTables(): Promise<LifeTable[]> {
  try {
    const raw = await AsyncStorage.getItem(TABLES);
    return raw ? (JSON.parse(raw) as LifeTable[]) : [];
  } catch {
    return [];
  }
}

export async function storeTables(t: LifeTable[]): Promise<void> {
  await AsyncStorage.setItem(TABLES, JSON.stringify(t));
}
