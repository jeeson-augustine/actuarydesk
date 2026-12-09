import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../components/theme';
import { num } from '../actuarial/parse';

/** Parse a plain number field. */
export const n = (v: string | undefined) => num(v ?? '');
/** Parse a field entered in percent ("5" or "5%" → 0.05). */
export const p = (v: string | undefined) => num((v ?? '').replace('%', '')) / 100;

/** Run a calculation; returns [result, errorMessage]. */
export function attempt<T>(f: () => T): [T | null, string | null] {
  try {
    const r = f();
    return [r, null];
  } catch (e) {
    return [null, e instanceof Error ? e.message : String(e)];
  }
}

export function req(x: number, name: string): number {
  if (!Number.isFinite(x)) throw new Error(`Enter ${name}.`);
  return x;
}

export function Screen({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: '100%', maxWidth: 820, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginBottom: 10 }}>
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '800' }}>{title}</Text>
          {subtitle ? <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{subtitle}</Text> : null}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Whole-number field (ages, terms). */
export function int(v: string | undefined, name: string): number {
  const x = n(v);
  if (!Number.isInteger(x)) throw new Error(`Enter ${name} as a whole number.`);
  return x;
}
