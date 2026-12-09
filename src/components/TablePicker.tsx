import { View } from 'react-native';
import { useApp } from '../AppContext';
import { ChipRow, Muted } from './ui';

/** Chip row to choose a life table (built-in and imported). */
export function TablePicker({ value, onChange, label = 'Life table' }: { value: string; onChange: (id: string) => void; label?: string }) {
  const { tables } = useApp();
  const ids = tables.map((t) => t.id);
  const labels = Object.fromEntries(tables.map((t) => [t.id, t.name]));
  const current = tables.find((t) => t.id === value) ?? tables[0];
  return (
    <View style={{ marginBottom: 6 }}>
      <Muted>{label}</Muted>
      <ChipRow options={ids} value={current.id} onChange={onChange} labels={labels} />
    </View>
  );
}
