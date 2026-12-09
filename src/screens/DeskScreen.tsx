import { useEffect, useState } from 'react';
import { EXAMPLES } from '../config/examples';
import { maxAge, makehamTable, parseTableCsv } from '../actuarial/lifetable';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { useApp } from '../AppContext';
import { useTheme } from '../components/theme';
import { Button, Card, ChipRow, DataArea, ErrorText, Field, FieldGrid, H2, Muted, ResultRow, ToolTabs } from '../components/ui';
import { APP_NAME, AUTHOR, CO_AUTHOR, CREDIT_LINE } from '../config/credits';
import { FORMULAS, type Formula } from '../config/formulas';
import { savedToCsv, shareCsv, sharePdf, toHtml } from '../services/export';
import { Screen } from './common';

type Tool = 'saved' | 'exam' | 'formulas' | 'tables' | 'settings';

export default function MoreScreen() {
  const [tool, setTool] = useState<Tool>('saved');
  return (
    <Screen title="Desk" subtitle="Saved work, exam prep, formulas, life tables, settings">
      <ToolTabs
        tools={[
          { id: 'saved', label: 'Saved' },
          { id: 'exam', label: 'Exam prep' },
          { id: 'formulas', label: 'Formulas' },
          { id: 'tables', label: 'Life tables' },
          { id: 'settings', label: 'Settings' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'saved' && <Saved />}
      {tool === 'exam' && <Exam />}
      {tool === 'tables' && <Tables />}
      {tool === 'formulas' && <Formulas />}
      {tool === 'settings' && <SettingsPane />}
    </Screen>
  );
}

function Saved() {
  const { saved, remove, openSaved } = useApp();
  const c = useTheme();
  const run = (f: () => Promise<void>) => f().catch((e: unknown) => Alert.alert('Export failed', e instanceof Error ? e.message : String(e)));
  if (!saved.length) {
    return (
      <Card>
        <H2>No saved calculations yet</H2>
        <Muted>Tap Save under any result to keep it here. Tap a saved item to reopen it with the same inputs.</Muted>
      </Card>
    );
  }
  return (
    <>
      <View style={{ flexDirection: 'row', columnGap: 8, marginBottom: 8 }}>
        <Button small variant="secondary" title="Export all as CSV" onPress={() => run(() => shareCsv('actuarydesk-saved', savedToCsv(saved)))} />
        <Button small variant="secondary" title="Export all as PDF" onPress={() => run(() => sharePdf(toHtml(saved)))} />
      </View>
      {saved.map((s) => (
        <Card key={s.id}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${s.title}`} onPress={() => openSaved(s)}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{s.title}</Text>
            <Text style={{ color: c.muted, fontSize: 12, marginBottom: 6 }}>
              {new Date(s.savedAt).toLocaleString()} · tap to reopen
            </Text>
            {s.rows.slice(0, 3).map(([k, v]) => (
              <ResultRow key={k} label={k} value={v} />
            ))}
          </Pressable>
          <Pressable
            accessibilityLabel={`Delete ${s.title}`}
            onPress={() =>
              Alert.alert('Delete saved calculation?', s.title, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => remove(s.id) },
              ])
            }
          >
            <Text style={{ color: c.danger, fontWeight: '700', marginTop: 8 }}>Delete</Text>
          </Pressable>
        </Card>
      ))}
    </>
  );
}

function Formulas() {
  const c = useTheme();
  const [show, setShow] = useState<Formula | null>(null);
  const groups = [...new Set(FORMULAS.map((f) => f.group))];
  return (
    <>
      <Muted>Tap a formula to show it full screen, for a meeting or a whiteboard.</Muted>
      {groups.map((g) => (
        <Card key={g} style={{ marginTop: 10 }}>
          <H2>{g}</H2>
          {FORMULAS.filter((f) => f.group === g).map((f) => (
            <Pressable
              key={f.name}
              accessibilityRole="button"
              onPress={() => setShow(f)}
              style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}
            >
              <Text style={{ color: c.text, fontWeight: '700', marginBottom: 2 }}>{f.name}</Text>
              {f.lines.map((l) => (
                <Text key={l} style={{ color: c.muted, fontFamily: 'Menlo', fontSize: 12 }}>
                  {l}
                </Text>
              ))}
            </Pressable>
          ))}
        </Card>
      ))}
      <Modal visible={!!show} animationType="fade" onRequestClose={() => setShow(null)} supportedOrientations={['portrait', 'landscape']}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <Pressable style={{ flex: 1 }} onPress={() => setShow(null)} accessibilityLabel="Close formula">
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}>
              <Text style={{ color: c.accent, fontSize: 16, fontWeight: '700', marginBottom: 8 }}>{show?.group}</Text>
              <Text style={{ color: c.text, fontSize: 30, fontWeight: '800', marginBottom: 24 }}>{show?.name}</Text>
              {show?.lines.map((l) => (
                <Text key={l} style={{ color: c.text, fontSize: 24, lineHeight: 38, fontFamily: 'Menlo' }} adjustsFontSizeToFit numberOfLines={2}>
                  {l}
                </Text>
              ))}
              <Text style={{ color: c.muted, marginTop: 32 }}>Tap anywhere to close</Text>
            </ScrollView>
          </Pressable>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function SettingsPane() {
  const { settings, updateSettings } = useApp();
  const [bio, setBio] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const hw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hw && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) {
        setBio(null);
        return;
      }
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      setBio(types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ? 'Face ID' : 'fingerprint / device passcode');
    })().catch(() => setBio(null));
  }, []);

  const toggleLock = async () => {
    if (settings.lock) {
      updateSettings({ lock: false });
      return;
    }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: `Turn on ${APP_NAME} lock` });
    if (r.success) updateSettings({ lock: true });
  };

  return (
    <>
      <Card>
        <H2>Appearance</H2>
        <ChipRow
          options={['dark', 'light', 'system'] as const}
          value={settings.theme}
          onChange={(t) => updateSettings({ theme: t })}
          labels={{ dark: 'Dark', light: 'Light', system: 'Match phone' }}
        />
      </Card>
      <Card>
        <H2>App lock</H2>
        <Muted>
          {bio
            ? `Ask for ${bio} when ${APP_NAME} opens or comes back from the background.`
            : 'Set up Face ID, Touch ID, a fingerprint or a device passcode in your phone settings to use the app lock.'}
        </Muted>
        <Button title={settings.lock ? 'Turn lock off' : 'Turn lock on'} variant={settings.lock ? 'secondary' : 'primary'} onPress={toggleLock} disabled={!bio && !settings.lock} />
      </Card>
      <Card>
        <H2>Privacy</H2>
        <Muted>
          Everything stays on this device: no account, no analytics, no API keys and no network calls. Imported life tables and saved
          calculations are stored only on this phone or tablet.
        </Muted>
      </Card>
      <Card>
        <H2>About</H2>
        <ResultRow label="App" value={`${APP_NAME} 1.0`} />
        <ResultRow label="Author" value={AUTHOR} />
        <ResultRow label="Co-author" value={CO_AUTHOR} />
        <View style={{ marginTop: 8 }}>
          <Muted>{CREDIT_LINE}. Results are model outputs for information and study; they are not actuarial advice or a signed actuarial opinion.</Muted>
        </View>
      </Card>
    </>
  );
}

function Exam() {
  const { openTool } = useApp();
  const c = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const topics = [...new Set(EXAMPLES.map((e) => e.topic))];
  return (
    <>
      <Muted>Worked examples in the style of the actuarial exams. Try each one, reveal the steps, then open the calculator with the inputs filled in.</Muted>
      {topics.map((t) => (
        <Card key={t} style={{ marginTop: 10 }}>
          <H2>{t}</H2>
          {EXAMPLES.filter((e) => e.topic === t).map((e) => {
            const isOpen = open === e.id;
            return (
              <View key={e.id} style={{ borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 8 }}>
                <Pressable accessibilityRole="button" onPress={() => setOpen(isOpen ? null : e.id)}>
                  <Text style={{ color: c.text, fontWeight: '700' }}>
                    {isOpen ? '▾ ' : '▸ '}
                    {e.title}
                  </Text>
                </Pressable>
                {isOpen && (
                  <View style={{ marginTop: 6 }}>
                    <Text style={{ color: c.text, lineHeight: 20 }}>{e.question}</Text>
                    {shown[e.id] ? (
                      <View style={{ marginTop: 8 }}>
                        {e.steps.map((s, k) => (
                          <Text key={s} style={{ color: c.muted, fontFamily: 'Menlo', fontSize: 12, lineHeight: 18 }}>
                            {`${k + 1}. ${s}`}
                          </Text>
                        ))}
                        <Text style={{ color: c.up, fontWeight: '800', marginTop: 6 }}>{`Answer: ${e.answer}`}</Text>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', columnGap: 8 }}>
                      {!shown[e.id] && <Button small variant="secondary" title="Show solution" onPress={() => setShown((s) => ({ ...s, [e.id]: true }))} />}
                      <Button small title="Open in calculator" onPress={() => openTool(e.open.screen, e.open.tool, e.open.inputs)} />
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      ))}
    </>
  );
}

const CSV_HINT = 'age,qx\n60,0.0081\n61,0.0089\n…';

function Tables() {
  const { tables, addTable, removeTable } = useApp();
  const c = useTheme();
  const [name, setName] = useState('');
  const [csv, setCsv] = useState('');
  const [mk, setMk] = useState({ name: 'Gompertz–Makeham', A: '0.0007', B: '0.00005', c: '1.10', from: '20' });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const flash = (msg: string) => {
    setError(null);
    setDone(msg);
    setTimeout(() => setDone(null), 2000);
  };
  return (
    <>
      {tables.map((t) => (
        <Card key={t.id}>
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{t.name}</Text>
          <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{`Ages ${t.minAge}–${maxAge(t)} · ${t.source}`}</Text>
          {!t.builtIn && (
            <Pressable
              accessibilityLabel={`Delete ${t.name}`}
              onPress={() =>
                Alert.alert('Delete table?', t.name, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => removeTable(t.id) },
                ])
              }
            >
              <Text style={{ color: c.danger, fontWeight: '700', marginTop: 6 }}>Delete</Text>
            </Pressable>
          )}
        </Card>
      ))}
      <Card>
        <H2>Import a table (CSV)</H2>
        <Muted>Paste two columns: age and q_x, or age and l_x (a header row is optional). Ages must be consecutive.</Muted>
        <Field label="Table name" value={name} onChangeText={setName} keyboard="text" wide />
        <DataArea label="age, q_x (or l_x)" value={csv} onChangeText={setCsv} placeholder={CSV_HINT} rows={6} />
        <Button
          title="Import table"
          onPress={() => {
            try {
              const t = parseTableCsv(csv, name);
              addTable(t);
              setCsv('');
              setName('');
              flash(`Added ${t.name}`);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        />
      </Card>
      <Card>
        <H2>Build from Makeham&apos;s law</H2>
        <Muted>μₓ = A + B·cˣ. Set A = 0 for Gompertz.</Muted>
        <FieldGrid>
          <Field label="Name" value={mk.name} onChangeText={(v) => setMk({ ...mk, name: v })} keyboard="text" wide />
          <Field label="A" value={mk.A} onChangeText={(v) => setMk({ ...mk, A: v })} />
          <Field label="B" value={mk.B} onChangeText={(v) => setMk({ ...mk, B: v })} />
          <Field label="c" value={mk.c} onChangeText={(v) => setMk({ ...mk, c: v })} />
          <Field label="From age" value={mk.from} onChangeText={(v) => setMk({ ...mk, from: v })} />
        </FieldGrid>
        <Button
          variant="secondary"
          title="Add Makeham table"
          onPress={() => {
            try {
              const from = Number(mk.from);
              if (!Number.isInteger(from) || from < 0 || from > 110) throw new Error('From age must be a whole number from 0 to 110.');
              const t = makehamTable(`custom-mk-${Date.now().toString(36)}`, mk.name.trim() || 'Makeham', `Makeham A=${mk.A}, B=${mk.B}, c=${mk.c}`, Number(mk.A), Number(mk.B), Number(mk.c), from);
              addTable(t);
              flash(`Added ${t.name}`);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        {done ? <Text style={{ color: c.up, marginTop: 6 }}>{done}</Text> : null}
      </Card>
    </>
  );
}
