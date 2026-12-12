import { SpaceGrotesk_700Bold, useFonts } from '@expo-google-fonts/space-grotesk';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './src/components/Icon';
import type { RootStackParamList, TabParamList } from './src/navigation';
import { refreshClassicCards } from './src/api/tcgdex';
import { DialogHost } from './src/components/Dialog';
import { BinderScreen } from './src/screens/BinderScreen';
import { CardScreen } from './src/screens/CardScreen';
import { CollectionScreen } from './src/screens/CollectionScreen';
import { DeckScreen } from './src/screens/DeckScreen';
import { DecksScreen } from './src/screens/DecksScreen';
import { ExploreScreen } from './src/screens/ExploreScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ImportScreen } from './src/screens/ImportScreen';
import { ListEditScreen, ListsScreen } from './src/screens/ListsScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { LigaQuoteScreen } from './src/screens/LigaQuoteScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ProxyScreen } from './src/screens/ProxyScreen';
import { ShareScreen } from './src/screens/ShareScreen';
import { useStore } from './src/store';
import { usePalette } from './src/theme';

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
          <Stack.Screen name="Search" component={ExploreScreen} />
          <Stack.Screen name="Import" component={ImportScreen} />
          <Stack.Screen name="Share" component={ShareScreen} />
          <Stack.Screen name="Proxy" component={ProxyScreen} />
          <Stack.Screen name="Lists" component={ListsScreen} />
          <Stack.Screen name="ListEdit" component={ListEditScreen} />
          <Stack.Screen name="Binder" component={BinderScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="LigaQuote" component={LigaQuoteScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <DialogHost />
    </SafeAreaProvider>
  );
}
