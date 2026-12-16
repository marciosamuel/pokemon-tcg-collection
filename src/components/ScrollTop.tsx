import React, { useCallback, useState } from 'react';
import { Pressable, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { usePalette } from '../theme';
import { Icon } from './Icon';

/** Tells when a list was scrolled far enough for the way back to the top to be worth a button. */
export function useScrollTop(after = 400) {
  const [far, setFar] = useState(false);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = e.nativeEvent.contentOffset.y > after;
      setFar((cur) => (cur === next ? cur : next));
    },
    [after],
  );
  // For when another list takes the place of the one that was scrolled.
  const reset = useCallback(() => setFar(false), []);
  return { far, onScroll, reset, scrollEventThrottle: 100 };
}

/** A round button over the corner of a long list that takes it back to its top. */
export function ScrollTopButton({ visible, onPress, bottom = 16 }: { visible: boolean; onPress: () => void; bottom?: number }) {
  const p = usePalette();
  if (!visible) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar ao topo"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        position: 'absolute',
        right: 16,
        bottom,
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: p.surface,
        borderWidth: 1,
        borderColor: p.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
      })}
    >
      <Icon name="up" size={22} color={p.text} />
    </Pressable>
  );
}
