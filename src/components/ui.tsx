import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useTheme, type Palette } from './theme';

export function useStyles<T>(factory: (c: Palette) => T): T {
  const c = useTheme();
  return useMemo(() => factory(c), [c, factory]);
}

const base = (c: Palette) =>
  StyleSheet.create({
    button: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', marginTop: 8 },
    primary: { backgroundColor: c.accent },
    secondary: { backgroundColor: c.cardAlt, borderWidth: 1, borderColor: c.border },
    danger: { backgroundColor: c.danger },
    buttonText: { fontSize: 15, fontWeight: '700' },
    card: { backgroundColor: c.card, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.border },
    chip: { borderRadius: 999, borderWidth: 1, borderColor: c.border, paddingVertical: 7, paddingHorizontal: 12, marginRight: 8, marginBottom: 8 },
    chipSel: { backgroundColor: c.accent, borderColor: c.accent },
    chipText: { color: c.text, fontSize: 13, fontWeight: '600' },
    label: { color: c.muted, fontSize: 12, fontWeight: '600', marginBottom: 4 },
    input: {
      backgroundColor: c.cardAlt,
      color: c.text,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      paddingHorizontal: 10,
      paddingVertical: 9,
      fontSize: 16,
      fontVariant: ['tabular-nums'],
    },
    field: { flexBasis: '47%', flexGrow: 1, marginBottom: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 },
    h2: { color: c.text, fontSize: 17, fontWeight: '700', marginBottom: 8 },
    muted: { color: c.muted, fontSize: 12, lineHeight: 17 },
    body: { color: c.text, fontSize: 14, lineHeight: 20 },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    rowLabel: { color: c.muted, fontSize: 14, flexShrink: 1, paddingRight: 8 },
    rowValue: { color: c.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'right' },
    error: { color: c.danger, fontSize: 13, marginTop: 6 },
  });

export function useBase() {
  return useStyles(base);
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  small?: boolean;
}) {
  const c = useTheme();
  const s = useBase();
  const fg = variant === 'primary' ? c.accentText : variant === 'danger' ? c.dangerText : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        s[variant],
        small && { paddingVertical: 8, paddingHorizontal: 12 },
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[s.buttonText, { color: fg }, small && { fontSize: 13 }]}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const s = useBase();
  return <View style={[s.card, style]}>{children}</View>;
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={useBase().h2}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={useBase().muted}>{children}</Text>;
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const s = useBase();
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, selected && s.chipSel]}
    >
      <Text style={[s.chipText, selected && { color: c.accentText }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow<T extends string>({
  options,
  value,
  onChange,
  labels,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {options.map((o) => (
        <Chip key={o} label={labels?.[o] ?? o} selected={o === value} onPress={() => onChange(o)} />
      ))}
    </View>
  );
}

/** Horizontal tool switcher at the top of a screen. */
export function ToolTabs<T extends string>({ tools, value, onChange }: { tools: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6, flexGrow: 0 }}>
      {tools.map((t) => (
        <Chip key={t.id} label={t.label} selected={t.id === value} onPress={() => onChange(t.id)} />
      ))}
    </ScrollView>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  keyboard = 'numeric',
  placeholder,
  wide,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  keyboard?: 'numeric' | 'text';
  placeholder?: string;
  wide?: boolean;
}) {
  const s = useBase();
  const c = useTheme();
  return (
    <View style={[s.field, wide && { flexBasis: '100%' }]}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={s.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        keyboardType={keyboard === 'numeric' ? 'numbers-and-punctuation' : 'default'}
        autoCapitalize={keyboard === 'text' ? 'characters' : 'none'}
        autoCorrect={false}
        selectTextOnFocus
      />
    </View>
  );
}

export function DataArea({
  label,
  value,
  onChangeText,
  placeholder,
  rows = 5,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  const s = useBase();
  const c = useTheme();
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[s.input, { minHeight: rows * 20, textAlignVertical: 'top', fontSize: 13, fontFamily: 'Menlo' }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        multiline
        autoCorrect={false}
        autoCapitalize="none"
      />
    </View>
  );
}

export function FieldGrid({ children }: { children: ReactNode }) {
  return <View style={useBase().grid}>{children}</View>;
}

export function ResultRow({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  const s = useBase();
  const c = useTheme();
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text selectable style={[s.rowValue, tone === 'up' && { color: c.up }, tone === 'down' && { color: c.down }]}>
        {value}
      </Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <Text style={useBase().error}>{children}</Text>;
}

/** Scrollable multi-column table of figures (first column left-aligned). */
export function DataTable({ headers, rows, maxRows = 200, firstWidth = 64, width = 96 }: { headers: string[]; rows: string[][]; maxRows?: number; firstWidth?: number; width?: number }) {
  const c = useTheme();
  const shown = rows.slice(0, maxRows);
  const cell = (j: number) => ({ paddingVertical: 5, paddingHorizontal: 6, width: j === 0 ? firstWidth : width });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View>
        <View style={{ flexDirection: 'row', backgroundColor: c.cardAlt, borderRadius: 6 }}>
          {headers.map((h, j) => (
            <Text key={h + j} style={[cell(j), { color: c.muted, fontSize: 11, fontWeight: '700', textAlign: j === 0 ? 'left' : 'right' }]}>
              {h}
            </Text>
          ))}
        </View>
        {shown.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }}>
            {r.map((v, j) => (
              <Text
                key={j}
                selectable
                style={[cell(j), { color: j === 0 ? c.muted : c.text, fontSize: 12, fontVariant: ['tabular-nums'], textAlign: j === 0 ? 'left' : 'right' }]}
              >
                {v}
              </Text>
            ))}
          </View>
        ))}
        {rows.length > maxRows ? <Text style={{ color: c.muted, fontSize: 11, marginTop: 4 }}>{`Showing ${maxRows} of ${rows.length} rows; export for all.`}</Text> : null}
      </View>
    </ScrollView>
  );
}
