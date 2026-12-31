import React from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from './theme';
import { Rise } from './motion';
import { Icon, type IconName } from './Icon';

/**
 * A panel that comes up from the bottom with whatever a screen puts in it, in the look of the menus
 * of the app. It closes on a tap outside, on the back button and on its own "Fechar".
 *
 * A window drawn behind the bars of the phone is not made smaller by the keyboard, so the panel is
 * kept above it here. The padding is only what the keyboard covers of the window: none without a
 * keyboard, and none on a phone that already made the window smaller.
 */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.62)', justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} />
        <Rise style={{ backgroundColor: p.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: p.border, paddingTop: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 12, maxHeight: '86%' }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: p.border, marginBottom: 12 }} />
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => ({ marginTop: 8, minHeight: 48, borderRadius: 14, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
          >
            <Text style={{ color: p.text, fontWeight: '700', fontSize: 15 }}>Fechar</Text>
          </Pressable>
        </Rise>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** One choice of a sheet: an icon, what it does and, under it, what comes of it. */
export function SheetAction({ icon, text, hint, destructive, onPress }: { icon: IconName; text: string; hint?: string; destructive?: boolean; onPress: () => void }) {
  const p = usePalette();
  const color = destructive ? p.danger : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: pressed ? p.surface2 : 'transparent' })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color, fontSize: 16, fontWeight: '600' }}>{text}</Text>
        {hint ? <Text style={{ color: p.muted, fontSize: 12 }}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}
