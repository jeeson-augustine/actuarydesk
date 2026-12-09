import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BUILT_IN_TABLES, SULT, type LifeTable } from './actuarial/lifetable';
import {
  addSaved,
  DEFAULT_SETTINGS,
  loadSaved,
  loadSettings,
  loadTables,
  removeSaved,
  storeSettings,
  storeTables,
  type SavedCalc,
  type Settings,
} from './services/storage';

export type TabId = 'life' | 'interest' | 'reserving' | 'pricing' | 'pensions' | 'more';

interface AppState {
  tab: TabId;
  setTab: (t: TabId) => void;
  saved: SavedCalc[];
  save: (item: Omit<SavedCalc, 'id' | 'savedAt'>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** A saved calculation waiting to be reopened by its tool. */
  pending: SavedCalc | null;
  openSaved: (s: SavedCalc) => void;
  clearPending: () => void;
  /** Open a tool with given inputs (exam examples). */
  openTool: (screen: TabId, tool: string, inputs: Record<string, string>) => void;
  /** Built-in and user tables. */
  tables: LifeTable[];
  addTable: (t: LifeTable) => void;
  removeTable: (id: string) => void;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  ready: boolean;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<TabId>('life');
  const [custom, setCustom] = useState<LifeTable[]>([]);
  const [saved, setSaved] = useState<SavedCalc[]>([]);
  const [pending, setPending] = useState<SavedCalc | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([loadSaved(), loadSettings(), loadTables()]).then(([s, st, t]) => {
      setSaved(s);
      setSettings(st);
      setCustom(t);
      setReady(true);
    });
  }, []);

  const save = useCallback(async (item: Omit<SavedCalc, 'id' | 'savedAt'>) => setSaved(await addSaved(item)), []);
  const remove = useCallback(async (id: string) => setSaved(await removeSaved(id)), []);
  const openSaved = useCallback((s: SavedCalc) => {
    setPending(s);
    setTab(s.screen as TabId);
  }, []);
  const clearPending = useCallback(() => setPending(null), []);
  const openTool = useCallback((screen: TabId, tool: string, inputs: Record<string, string>) => {
    setPending({ id: `open-${Date.now()}`, screen, tool, title: '', inputs, rows: [], savedAt: '' });
    setTab(screen);
  }, []);
  const addTable = useCallback((t: LifeTable) => {
    setCustom((prev) => {
      const next = [...prev.filter((x) => x.id !== t.id), t];
      storeTables(next);
      return next;
    });
  }, []);
  const removeTable = useCallback((id: string) => {
    setCustom((prev) => {
      const next = prev.filter((x) => x.id !== id);
      storeTables(next);
      return next;
    });
  }, []);
  const tables = useMemo(() => [...BUILT_IN_TABLES, ...custom], [custom]);
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      storeSettings(next);
      return next;
    });
  }, []);

  return (
    <Ctx.Provider value={{ tab, setTab, saved, save, remove, pending, openSaved, clearPending, openTool, tables, addTable, removeTable, settings, updateSettings, ready }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

/** Current tool on a screen; jumps to the tool of a saved calculation being reopened. */
export function useToolSwitch<T extends string>(screen: TabId, initial: T): [T, (t: T) => void] {
  const { pending } = useApp();
  const [tool, setTool] = useState<T>(pending && pending.screen === screen ? (pending.tool as T) : initial);
  const [seen, setSeen] = useState<string | null>(pending?.id ?? null);
  if (pending && pending.screen === screen && pending.id !== seen) {
    // Adjusting state while rendering (React's recommended alternative to an effect).
    setSeen(pending.id);
    setTool(pending.tool as T);
  }
  return [tool, setTool];
}

/** String-valued form state for a tool, prefilled from a saved calculation when one is reopened. */
export function useForm<K extends string>(
  toolId: string,
  defaults: Record<K, string>,
): [Record<K, string>, (k: K) => (v: string) => void, (all: Record<K, string>) => void] {
  const { pending, clearPending } = useApp();
  const mine = pending && pending.tool === toolId ? pending : null;
  const [values, setValues] = useState<Record<K, string>>(() =>
    mine ? { ...defaults, ...(mine.inputs as Record<K, string>) } : defaults,
  );
  const [seen, setSeen] = useState<string | null>(mine?.id ?? null);
  if (mine && mine.id !== seen) {
    setSeen(mine.id);
    setValues({ ...defaults, ...(mine.inputs as Record<K, string>) });
  }
  // Once this tool has taken the saved inputs, nothing else should reopen them.
  useEffect(() => {
    if (mine) clearPending();
  }, [mine, clearPending]);
  const set = (k: K) => (v: string) => setValues((prev) => ({ ...prev, [k]: v }));
  return [values, set, setValues];
}

/** Look up a table by id (falls back to the SULT if it was deleted). */
export function useTable(id: string): LifeTable {
  const { tables } = useApp();
  return tables.find((t) => t.id === id) ?? SULT;
}
