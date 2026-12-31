import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { Icon, type IconName } from '../../ui/Icon';
import { PokeBall } from '../../ui/PokeBall';
import { usePalette } from '../../ui/theme';

const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  collection: 'collection',
  explore: 'search',
  decks: 'decks',
  binders: 'book',
};

export default function TabsLayout() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      // The system back button returns to the tab that was open before, not always to the first one.
      backBehavior="history"
      screenOptions={({ route }) => ({
        headerShown: false,
        // Tabs out of sight are not frozen: waking a frozen tab redraws all of it at once, and on
        // the phone that made changing tabs slow (reported on 1.54.0).
        // Without this the bar sits on top of the keyboard and eats half of the screen.
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: p.dark ? p.accent : p.link,
        tabBarInactiveTintColor: p.muted,
        // The bar grows by the system navigation area, so labels never end up under it.
        tabBarStyle: {
          backgroundColor: p.bar,
          // Light has no contrast between the bar and the page without a line.
          borderTopWidth: p.dark ? 0 : 1,
          borderTopColor: p.border,
          height: 68 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarIcon: ({ color, focused }) =>
          route.name === 'explore' ? (
            // The ball rises over the edge of the bar; the box keeps the height of the other icons.
            <View style={{ width: 66, height: 28, alignItems: 'center', justifyContent: 'flex-end' }}>
              <PokeBall active={focused} />
            </View>
          ) : (
            <Icon name={TAB_ICONS[route.name]} size={23} color={String(color)} />
          ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="collection" options={{ title: 'Coleção' }} />
      <Tabs.Screen name="explore" options={{ title: 'Buscar' }} />
      <Tabs.Screen name="decks" options={{ title: 'Decks' }} />
      <Tabs.Screen name="binders" options={{ title: 'Fichários' }} />
    </Tabs>
  );
}
