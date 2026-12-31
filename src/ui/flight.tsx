import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, type GestureResponderEvent } from 'react-native';
import type { Card } from '../types';
import { DURATION, lessMotion } from './motion';
import { CardImage } from './ui';

type Rect = { x: number; y: number; w: number; h: number };
type Measurable = { getBoundingClientRect?: () => { x: number; y: number; width: number; height: number } };

/** Where something is on the screen, read at once: the page of the card opens in the same tap. */
function rectOf(node: unknown): Rect | null {
  const r = (node as Measurable | null)?.getBoundingClientRect?.();
  return r && r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
}

/** The picture last pressed, by the card on it. A page opened too long after has nothing to do with it. */
let origin: { cardId: string; rect: Rect; at: number } | null = null;
const FRESH = 700;

/** Notes where the picture of a card is as it is pressed, for its page to open from there. */
export function takeOff(cardId: string, e: GestureResponderEvent) {
  origin = null;
  if (lessMotion()) return;
  const rect = rectOf(e.currentTarget);
  // What is pressed may have a name under the picture, so the height comes from the shape of a card.
  if (rect) origin = { cardId, rect: { ...rect, h: (rect.w * 88) / 63 }, at: Date.now() };
}

/** Whether the page of this card is about to open from its picture. */
export const hasOrigin = (cardId: string) => origin?.cardId === cardId && Date.now() - origin.at < FRESH;

/**
 * On the page of a card: its picture comes from the place where it was pressed. `hero` goes on the
 * picture of the page, `root` on the view that fills the screen and `overlay` as its last child.
 * The picture of the page stays hidden while the one that travels is on its way.
 */
export function useLanding(cardId: string, card: Card | undefined) {
  const [from] = useState(() => (hasOrigin(cardId) ? origin!.rect : null));
  const [flying, setFlying] = useState(!!from);
  const [to, setTo] = useState<{ rect: Rect; dx: number; dy: number } | null>(null);
  const [at] = useState(() => new Animated.Value(0));
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const hero = useRef<React.ComponentRef<typeof View>>(null);
  const measured = useRef(false);

  const onHeroLayout = useCallback(() => {
    if (!from || measured.current) return;
    measured.current = true;
    const page = rectOf(root.current);
    const at = rectOf(hero.current);
    if (!page || !at) return setFlying(false);
    // Both places are told from the corner of the page, whatever the system counts from.
    setTo({ rect: { ...at, x: at.x - page.x, y: at.y - page.y }, dx: from.x + from.w / 2 - (at.x + at.w / 2), dy: from.y + from.h / 2 - (at.y + at.h / 2) });
  }, [from]);

  useEffect(() => {
    if (!flying) return;
    // Whatever happens to the measures, the picture is never left out of the page.
    const giveUp = setTimeout(() => setFlying(false), 900);
    return () => clearTimeout(giveUp);
  }, [flying]);
  useEffect(() => {
    if (!to) return;
    const flight = Animated.timing(at, { toValue: 1, duration: DURATION.normal + 40, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    flight.start(({ finished }) => finished && setFlying(false));
    return () => flight.stop();
  }, [to, at]);

  const overlay =
    flying && to && from && card ? (
      <Animated.View
        testID="card-flight"
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          left: to.rect.x,
          top: to.rect.y,
          width: to.rect.w,
          height: to.rect.h,
          transform: [
            { translateX: at.interpolate({ inputRange: [0, 1], outputRange: [to.dx, 0] }) },
            { translateY: at.interpolate({ inputRange: [0, 1], outputRange: [to.dy, 0] }) },
            { scale: at.interpolate({ inputRange: [0, 1], outputRange: [from.w / to.rect.w, 1] }) },
          ],
        }}
      >
        <CardImage card={card} instant style={{ width: to.rect.w, borderRadius: to.rect.w / 22 }} />
      </Animated.View>
    ) : null;
  return { root, hero, onHeroLayout, flying, overlay };
}
