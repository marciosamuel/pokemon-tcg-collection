import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HEADING, usePalette } from './theme';
import { Rise } from './motion';
import { Icon, type IconName } from './Icon';

/**
 * The app's own dialogs, menus and toasts. Nothing here uses the system alert: every dialog is
 * drawn by the app and closes on a tap outside or on the back button.
 */
export type DialogAction = {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
  icon?: IconName;
};

type DialogState = { title: string; message?: string; actions: DialogAction[]; menu: boolean };
type ToastState = { id: number; message: string; long: boolean; undo?: () => void; bottom?: number; stay?: number };

let setDialog: ((d: DialogState | null) => void) | null = null;
let setToast: ((t: ToastState | null) => void) | null = null;
let toastId = 0;

/** A message or a confirmation, centered. With no actions it gets a single "OK". */
export function alert(title: string, message?: string, actions?: DialogAction[]) {
  setDialog?.({ title, message, actions: actions?.length ? actions : [{ text: 'OK' }], menu: false });
}

/** A list of choices that slides up from the bottom. A "Cancelar" row is always there. */
export function menu(title: string, actions: DialogAction[], message?: string) {
  setDialog?.({ title, message, actions: actions.filter((a) => a.style !== 'cancel'), menu: true });
}

/** A short note near the bottom of the screen that goes away by itself. `bottom` lifts it over what the screen has down there. */
export function toast(message: string, long = false, bottom?: number) {
  setToast?.({ id: ++toastId, message, long, bottom });
}

/** A note of something that was just done, with "Desfazer" beside it for a few seconds (`stay`, in ms, 5 s when unset). */
export function toastUndo(message: string, undo: () => void, bottom?: number, stay?: number) {
  setToast?.({ id: ++toastId, message, long: true, undo, bottom, stay });
}

function ToastView({ state }: { state: ToastState | null }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!state) return;
    setShown(state);
    opacity.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(state.undo ? state.stay ?? 5000 : state.long ? 3400 : 1700),
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => finished && setShown(null));
    return () => anim.stop();
  }, [state, opacity]);

  if (!shown) return null;
  return (
    <View pointerEvents={shown.undo ? 'box-none' : 'none'} style={{ position: 'absolute', left: 0, right: 0, bottom: shown.bottom ?? insets.bottom + 92, alignItems: 'center', paddingHorizontal: 24 }}>
      <Animated.View
        style={{
          opacity,
          transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
          backgroundColor: p.dark ? '#F4F6FF' : '#0E1430',
          borderRadius: 999,
          paddingHorizontal: 16,
          paddingVertical: shown.undo ? 4 : 10,
          maxWidth: 420,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Text style={{ flexShrink: 1, color: p.dark ? '#0A0F1F' : '#FFFFFF', fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{shown.message}</Text>
        {shown.undo ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              shown.undo?.();
              setShown(null);
            }}
            style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 }}
          >
            <Text style={{ color: p.dark ? '#2443B8' : '#FFD23F', fontSize: 13, fontWeight: '800' }}>Desfazer</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Mounted once, at the root of the app. */
export function DialogHost() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [dialog, setState] = useState<DialogState | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);

  useEffect(() => {
    setDialog = setState;
    setToast = setToastState;
    return () => {
      setDialog = null;
      setToast = null;
    };
  }, []);

  const close = () => setState(null);
  // Close first, then run the action: an action may open the next dialog.
  const run = (a: DialogAction) => {
    setState(null);
    a.onPress?.();
  };

  const button = (a: DialogAction, key: number, primary: boolean) => {
    const destructive = a.style === 'destructive';
    const bg = destructive ? p.danger : primary ? p.primary : p.surface2;
    const fg = destructive ? (p.dark ? '#0A0F1F' : '#FFFFFF') : primary ? p.onPrimary : p.text;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        onPress={() => run(a)}
        style={({ pressed }) => ({ flex: 1, minHeight: 46, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, opacity: pressed ? 0.8 : 1 })}
      >
        <Text style={{ color: fg, fontWeight: '700', fontSize: 15, textAlign: 'center' }}>{a.text}</Text>
      </Pressable>
    );
  };

  const centered = (d: DialogState) => {
    // "Cancel" goes first, and the last of the others is the main action.
    const cancel = d.actions.filter((a) => a.style === 'cancel');
    const rest = d.actions.filter((a) => a.style !== 'cancel');
    const ordered = [...cancel, ...rest];
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 28 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={close} />
        <View style={{ backgroundColor: p.surface, borderRadius: 24, borderWidth: 1, borderColor: p.border, padding: 20, gap: 12, maxHeight: '80%' }}>
          <Text style={{ fontFamily: HEADING, fontSize: 19, color: p.text }}>{d.title}</Text>
          {d.message ? (
            <ScrollView style={{ flexGrow: 0 }}>
              <Text style={{ color: p.muted, fontSize: 14, lineHeight: 20 }}>{d.message}</Text>
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: ordered.length > 2 ? 'column' : 'row', gap: 10, marginTop: 4 }}>
            {ordered.map((a, i) => button(a, i, i === ordered.length - 1 && a.style !== 'cancel'))}
          </View>
        </View>
      </View>
    );
  };

  const sheet = (d: DialogState) => (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={close} />
      <Rise style={{ backgroundColor: p.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: p.border, paddingTop: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 12, maxHeight: '80%' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: p.border, marginBottom: 12 }} />
        <View style={{ paddingHorizontal: 10, paddingBottom: 8, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontFamily: HEADING, fontSize: 18, color: p.text }}>
            {d.title}
          </Text>
          {d.message ? <Text style={{ color: p.muted, fontSize: 13 }}>{d.message}</Text> : null}
        </View>
        <ScrollView style={{ flexGrow: 0 }}>
          {d.actions.map((a, i) => {
            const color = a.style === 'destructive' ? p.danger : p.text;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => run(a)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 10, borderRadius: 14, backgroundColor: pressed ? p.surface2 : 'transparent' })}
              >
                {a.icon ? (
                  <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={a.icon} size={18} color={color} />
                  </View>
                ) : null}
                <Text numberOfLines={2} style={{ flex: 1, color, fontSize: 16, fontWeight: '600' }}>
                  {a.text}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => ({ marginTop: 8, minHeight: 48, borderRadius: 14, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color: p.text, fontWeight: '700', fontSize: 15 }}>Cancelar</Text>
        </Pressable>
      </Rise>
    </View>
  );

  return (
    <>
      <ToastView state={toastState} />
      <Modal visible={!!dialog} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.62)' }}>{dialog ? (dialog.menu ? sheet(dialog) : centered(dialog)) : null}</View>
      </Modal>
    </>
  );
}
