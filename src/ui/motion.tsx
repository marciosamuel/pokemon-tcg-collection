import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { usePalette } from './theme';

/** How long things take to move, in ms: short enough that nobody waits for them. */
export const DURATION = { quick: 150, normal: 220 } as const;

// Whether the phone asks for less movement. Kept here so an animation can ask without a hook.
let reduced = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((on) => {
    reduced = on;
  })
  .catch(() => undefined);
AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
  reduced = on;
});

/** True when the person asked the phone for less movement: what would move just appears. */
export const lessMotion = () => reduced;

/** A panel that comes up from below as it appears. */
export function Rise({ children, style, from = 56 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const [at] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (!reduced) Animated.timing(at, { toValue: 1, duration: DURATION.normal, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [at]);
  return <Animated.View style={[style, { transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** Gives a small jump when `value` changes, so a count that moved is noticed where it is. */
export function Bump({ value, children, style }: { value: number | string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [size] = useState(() => new Animated.Value(1));
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    if (reduced) return;
    size.setValue(1.22);
    Animated.timing(size, { toValue: 1, duration: DURATION.normal, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [value, size]);
  return <Animated.View style={[style, { transform: [{ scale: size }] }]}>{children}</Animated.View>;
}

/** Card shapes in the place of the ones still loading, breathing slowly. */
export function SkeletonGrid({ width, columns = 3, rows = 3, gap = 12 }: { width: number; columns?: number; rows?: number; gap?: number }) {
  const p = usePalette();
  const [tone] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) return;
    const to = (toValue: number) => Animated.timing(tone, { toValue, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(0.45), to(1)]));
    loop.start();
    return () => loop.stop();
  }, [tone]);
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Carregando as cartas" style={{ flexDirection: 'row', flexWrap: 'wrap', gap, opacity: tone }}>
      {Array.from({ length: columns * rows }, (_, i) => (
        <View key={i} style={{ width, gap: 6 }}>
          <View style={{ width, aspectRatio: 63 / 88, borderRadius: 8, backgroundColor: p.surface2 }} />
          <View style={{ width: '70%', height: 10, borderRadius: 5, backgroundColor: p.surface2 }} />
        </View>
      ))}
    </Animated.View>
  );
}
