import { SpaceGrotesk_700Bold, useFonts } from '@expo-google-fonts/space-grotesk';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './src/ui/Icon';
import type { RootStackParamList, TabParamList } from './src/navigation';
import { refreshClassicCards } from './src/data/tcgdex';
import { useQuotes } from './src/features/quotes/quotes';
import { alert, DialogHost, toast } from './src/ui/Dialog';
import { BinderScreen } from './src/features/binders/BinderScreen';
import { CardScreen } from './src/features/cards/CardScreen';
import { CollectionScreen } from './src/features/collection/CollectionScreen';
import { DeckScreen } from './src/features/decks/DeckScreen';
import { DecksScreen } from './src/features/decks/DecksScreen';
import { ExploreScreen } from './src/features/search/ExploreScreen';
import { HomeScreen } from './src/features/collection/HomeScreen';
import { ImportScreen } from './src/features/import/ImportScreen';
import { ListEditScreen, ListsScreen } from './src/features/binders/ListsScreen';
import { ScanScreen } from './src/features/scan/ScanScreen';
import { LigaQuoteScreen } from './src/features/quotes/LigaQuoteScreen';
import { QuoteAllScreen } from './src/features/quotes/QuoteAllScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { DeckNeedsScreen } from './src/features/decks/DeckNeedsScreen';
import { OpeningScreen } from './src/features/openings/OpeningScreen';
import { OpeningsScreen } from './src/features/openings/OpeningsScreen';
import { ProxyScreen } from './src/features/proxy/ProxyScreen';
import { TournamentScreen } from './src/features/decks/TournamentScreen';
import { ShareScreen } from './src/features/share/ShareScreen';
import { useStore } from './src/store';
import { movedFromOldStorage, onSaveError } from './src/store/storage';
import { splitFoilCopies } from './src/features/cards/finishes';
import { strayPrints } from './src/features/cards/prints';
import { exportBackupZip } from './src/features/settings/backup';
import { strayIds } from './src/features/collection/recover';
import { usePalette } from './src/ui/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const TAB_ICONS: Record<keyof TabParamList, IconName> = {
  Home: 'home',
  Collection: 'book',
  Scan: 'scan',
  Decks: 'decks',
  Explore: 'search',
};

function Tabs() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      // The system back button returns to the tab that was open before, not always to the first one.
      backBehavior="history"
      screenOptions={({ route }) => ({
        headerShown: false,
        // Without this the bar sits on top of the keyboard and eats half of the screen.
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: p.dark ? p.accent : p.link,
        tabBarInactiveTintColor: p.muted,
        // The bar grows by the system navigation area, so labels never end up under it.
        tabBarStyle: {
          backgroundColor: p.dark ? '#0F1528' : p.surface,
          borderTopColor: p.border,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color }) =>
          route.name === 'Scan' ? (
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 18,
                backgroundColor: p.accent,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: -4,
                elevation: 6,
              }}
            >
              <Icon name="scan" size={24} color={p.onAccent} />
            </View>
          ) : (
            <Icon name={TAB_ICONS[route.name]} size={22} color={color} />
          ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Início' }} />
      <Tab.Screen name="Collection" component={CollectionScreen} options={{ title: 'Coleção' }} />
      <Tab.Screen name="Scan" component={ScanScreen} options={{ title: '', tabBarAccessibilityLabel: 'Escanear carta' }} />
      <Tab.Screen name="Decks" component={DecksScreen} options={{ title: 'Decks' }} />
      <Tab.Screen name="Explore" component={ExploreScreen} options={{ title: 'Buscar' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const p = usePalette();
  const [fontsLoaded] = useFonts({ SpaceGrotesk_700Bold });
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
        'Não consegui gravar a coleção',
        `O aparelho recusou a gravação (${e.message}). O que você mudou agora vale só enquanto o app estiver aberto. Libere espaço no aparelho e, antes de fechar o app, guarde um backup.`,
        [
          { text: 'Guardar backup agora', onPress: () => void exportBackupZip().catch(() => toast('Não consegui criar o backup.', true)) },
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
      if (!movedFromOldStorage(useStore.persist.getOptions().name ?? '')) return;
      useStore.getState().setSettings(strayIds().length ? { strayNote: true } : {});
    };
    run();
    const offs = [useStore.persist.onFinishHydration(run), useQuotes.persist.onFinishHydration(run)];
    return () => offs.forEach((off) => off());
  }, []);
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: p.bg }} />;
  const base = p.dark ? DarkTheme : DefaultTheme;
  return (
    <SafeAreaProvider>
      <NavigationContainer
        theme={{ ...base, colors: { ...base.colors, background: p.bg, card: p.surface, text: p.text, border: p.border, primary: p.link } }}
      >
        <StatusBar style={p.dark ? 'light' : 'dark'} />
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
          <Stack.Screen name="Tabs" component={Tabs} />
          {/* Going to the previous card of a list slides the other way. */}
          <Stack.Screen name="Card" component={CardScreen} options={({ route }) => ({ animationTypeForReplace: route.params?.dir === -1 ? 'pop' : 'push' })} />
          <Stack.Screen name="Deck" component={DeckScreen} />
          <Stack.Screen name="DeckNeeds" component={DeckNeedsScreen} />
          <Stack.Screen name="Search" component={ExploreScreen} />
          <Stack.Screen name="Import" component={ImportScreen} />
          <Stack.Screen name="Share" component={ShareScreen} />
          <Stack.Screen name="Proxy" component={ProxyScreen} />
          <Stack.Screen name="Tournament" component={TournamentScreen} />
          <Stack.Screen name="Lists" component={ListsScreen} />
          <Stack.Screen name="ListEdit" component={ListEditScreen} />
          <Stack.Screen name="Binder" component={BinderScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="LigaQuote" component={LigaQuoteScreen} />
          <Stack.Screen name="QuoteAll" component={QuoteAllScreen} />
          <Stack.Screen name="Openings" component={OpeningsScreen} />
          <Stack.Screen name="Opening" component={OpeningScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <DialogHost />
    </SafeAreaProvider>
  );
}
