import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../ui/Icon';
import { usePalette } from '../../ui/theme';

const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  collection: 'book',
  scan: 'scan',
  decks: 'decks',
  explore: 'search',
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
        // A tab that is not in sight does not redraw while another one changes the collection.
        freezeOnBlur: true,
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
          route.name === 'scan' ? (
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
            <Icon name={TAB_ICONS[route.name]} size={22} color={String(color)} />
          ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="collection" options={{ title: 'Coleção' }} />
      <Tabs.Screen name="scan" options={{ title: '', tabBarAccessibilityLabel: 'Escanear carta' }} />
      <Tabs.Screen name="decks" options={{ title: 'Decks' }} />
      <Tabs.Screen name="explore" options={{ title: 'Buscar' }} />
    </Tabs>
  );
}
