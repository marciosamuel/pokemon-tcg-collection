import { useFonts } from '@expo-google-fonts/rubik/useFonts';
import { Rubik_700Bold } from '@expo-google-fonts/rubik/700Bold';
import { Rubik_800ExtraBold } from '@expo-google-fonts/rubik/800ExtraBold';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';
import { refreshClassicCards } from '../data/tcgdex';
import { useQuotes } from '../features/quotes/quotes';
import { QuoteRunner } from '../features/quotes/QuoteRunner';
import { keepHistory } from '../features/insights/store';
import { alert, DialogHost, toast } from '../ui/Dialog';
import { CardActionsHost } from '../features/cards/CardActions';
import { useStore } from '../store';
import { movedFromOldStorage, onSaveError } from '../store/storage';
import { splitFoilCopies } from '../features/cards/finishes';
import { strayPrints } from '../features/cards/prints';
import { keepInDrive } from '../features/cloud/cloudBackup';
import { navigation } from '../navigation';
import { exportBackupZip } from '../features/settings/backup';
import { strayIds } from '../features/collection/recover';
import { withTradeBinder } from '../features/binders/tradeBinder';
import { usePalette } from '../ui/theme';

// The splash stays until the title font is there, and no screen is mounted before it.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const p = usePalette();
  const [fontsLoaded, fontError] = useFonts({ Rubik_700Bold, Rubik_800ExtraBold });
  useEffect(() => {
    // One-off repair of cards saved by older versions; it needs the set list, so it waits for the network.
    const run = () =>
      refreshClassicCards(Object.values(useStore.getState().cards))
        .then((fixed) => fixed.length && useStore.getState().upsertCards(fixed))
        .catch(() => undefined);
    // The saved collection loads a moment after the app opens.
    if (useStore.persist.hasHydrated()) run();
    else return useStore.persist.onFinishHydration(() => void run());
  }, []);
  useEffect(() => {
    // A save that fails is said out loud: the changes then live only while the app is open.
    let last = 0;
    return onSaveError((e) => {
      if (Date.now() - last < 5 * 60 * 1000) return;
      last = Date.now();
      alert(
        'Não foi possível gravar a coleção',
        `O aparelho recusou a gravação (${e.message}). O que você mudou agora vale só enquanto o app estiver aberto. Libere espaço no aparelho e, antes de fechar o app, guarde um backup.`,
        [
          { text: 'Guardar backup agora', onPress: () => void exportBackupZip().catch(() => toast('Não foi possível criar o backup.', true)) },
          { text: 'Fechar', style: 'cancel' },
        ],
      );
    });
  }, []);
  useEffect(() => {
    // The first time this version opens, the collection comes from the place older versions kept
    // it. It is written to its new files right away, and the cards that still have a quote but are
    // not in it are offered on the home screen: older versions could lose a save without warning.
    const run = () => {
      if (!useStore.persist.hasHydrated() || !useQuotes.persist.hasHydrated()) return;
      if (movedFromOldStorage(useQuotes.persist.getOptions().name ?? '')) useQuotes.setState({});
      if (!useStore.getState().settings.foilsSplit) {
        // Foil copies counted inside a card (version 1.32) become copies of the card of their finish.
        const split = splitFoilCopies(useStore.getState().owned, useStore.getState().cards);
        if (split) {
          useStore.getState().upsertCards(split.cards);
          useStore.setState((s) => ({
            owned: split.owned,
            states: { ...Object.fromEntries(split.cards.map((c) => [c.id, { want: 0, lists: [], addedAt: Date.now() }])), ...s.states },
          }));
        }
        useStore.getState().setSettings({ foilsSplit: true });
      }
      if (!useStore.getState().settings.printsChecked) {
        for (const id of strayPrints(useQuotes.getState().prints, useStore.getState().owned)) useQuotes.getState().setPrint(id);
        useStore.getState().setSettings({ printsChecked: true });
      }
      // The binder of the cards for trade and sale is there from the start: it fills itself.
      if (!useStore.getState().settings.tradeBinder) useStore.setState((s) => withTradeBinder(s));
      if (!movedFromOldStorage(useStore.persist.getOptions().name ?? '')) return;
      useStore.getState().setSettings(strayIds().length ? { strayNote: true } : {});
    };
    run();
    const offs = [useStore.persist.onFinishHydration(run), useQuotes.persist.onFinishHydration(run)];
    return () => offs.forEach((off) => off());
  }, []);
  useEffect(() => keepHistory(), []);
  useEffect(
    () =>
      keepInDrive((why) =>
        alert('O backup no Drive está parado', `${why} As mudanças dos últimos dias estão só neste aparelho.`, [
          { text: 'Abrir os ajustes', onPress: () => navigation.navigate('Settings') },
          { text: 'Depois', style: 'cancel' },
        ]),
      ),
    [],
  );
  useEffect(() => {
    // The color behind the screens shows while one fades into the other: in the light theme it was still dark.
    void SystemUI.setBackgroundColorAsync(p.bg).catch(() => undefined);
  }, [p.bg]);
  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);
  // Android keeps the width a text was measured with: drawn before the font is there, the titles of
  // the first screen were measured in the system font and lost their last letters.
  if (!fontsLoaded && !fontError) return null;
  const base = p.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: p.bg, card: p.surface, text: p.text, border: p.border, primary: p.link } }}>
      <StatusBar style={p.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
        <Stack.Screen name="(tabs)" />
        {/* Going to the previous card of a list slides the other way. */}
        <Stack.Screen name="card" options={({ route }) => {
          const { dir, zoom } = (route.params ?? {}) as { dir?: unknown; zoom?: unknown };
          // Opened from its picture, the page only fades in: what moves is the picture.
          return { animationTypeForReplace: String(dir) === '-1' ? 'pop' : 'push', animation: String(zoom) === '1' ? 'fade' : 'default' };
        }} />
      </Stack>
      <CardActionsHost />
      <QuoteRunner />
      <DialogHost />
    </ThemeProvider>
  );
}
