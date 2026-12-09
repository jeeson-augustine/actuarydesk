import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppProvider, useApp, type TabId } from './src/AppContext';
import { DARK, LIGHT, ThemeContext, useTheme } from './src/components/theme';
import { Button } from './src/components/ui';
import { APP_NAME, CREDIT_LINE } from './src/config/credits';
import DeskScreen from './src/screens/DeskScreen';
import InterestScreen from './src/screens/InterestScreen';
import LifeScreen from './src/screens/LifeScreen';
import PensionsScreen from './src/screens/PensionsScreen';
import PricingScreen from './src/screens/PricingScreen';
import ReservingScreen from './src/screens/ReservingScreen';

/** ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic). */
export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Themed />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Themed() {
  const { settings } = useApp();
  const scheme = useColorScheme();
  const palette = settings.theme === 'light' || (settings.theme === 'system' && scheme === 'light') ? LIGHT : DARK;
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(palette.bg).catch(() => undefined);
  }, [palette]);
  return (
    <ThemeContext.Provider value={palette}>
      <StatusBar style={palette.dark ? 'light' : 'dark'} />
      <Gate />
    </ThemeContext.Provider>
  );
}

/** Shows a lock screen when the app lock is on, at launch and after returning from the background. */
function Gate() {
  const { settings, ready } = useApp();
  const c = useTheme();
  const [unlocked, setUnlocked] = useState(false);
  const busy = useRef(false);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: `Unlock ${APP_NAME}` });
      if (r.success) setUnlocked(true);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (ready && settings.lock && !unlocked) unlock();
  }, [ready, settings.lock, unlocked, unlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' && settings.lock && !busy.current) setUnlocked(false);
    });
    return () => sub.remove();
  }, [settings.lock]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (settings.lock && !unlocked) {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg, justifyContent: 'center', padding: 32 }]}>
        <Text style={{ color: c.text, fontSize: 32, fontWeight: '800', textAlign: 'center' }}>{APP_NAME}</Text>
        <Text style={{ color: c.muted, textAlign: 'center', marginVertical: 12 }}>Locked</Text>
        <Button title="Unlock" onPress={unlock} />
      </SafeAreaView>
    );
  }
  return <Shell />;
}

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'life', label: 'Life', icon: 'ℓ' },
  { id: 'interest', label: 'Interest', icon: '%' },
  { id: 'reserving', label: 'Reserving', icon: '▦' },
  { id: 'pricing', label: 'Pricing', icon: 'λ' },
  { id: 'pensions', label: 'Pensions', icon: '℘' },
  { id: 'more', label: 'Desk', icon: '☰' },
];

function Shell() {
  const { tab, setTab } = useApp();
  const c = useTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      <View style={styles.fill}>
        {tab === 'life' && <LifeScreen />}
        {tab === 'interest' && <InterestScreen />}
        {tab === 'reserving' && <ReservingScreen />}
        {tab === 'pricing' && <PricingScreen />}
        {tab === 'pensions' && <PensionsScreen />}
        {tab === 'more' && <DeskScreen />}
      </View>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border }}>
        <View style={styles.tabbar} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.label}
                onPress={() => setTab(t.id)}
                style={styles.tab}
              >
                <Text style={{ color: on ? c.accent : c.muted, fontSize: 18, fontWeight: '800' }}>{t.icon}</Text>
                <Text style={{ color: on ? c.accent : c.muted, fontSize: 11, fontWeight: '600' }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
      <Text style={{ position: 'absolute', opacity: 0 }} accessibilityElementsHidden>
        {CREDIT_LINE}
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tabbar: { flexDirection: 'row', maxWidth: 820, width: '100%', alignSelf: 'center' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
});
