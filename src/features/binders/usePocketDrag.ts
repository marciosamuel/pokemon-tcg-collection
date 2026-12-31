import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { pocketAt, pocketCorner, type PageGrid } from './pockets';

/** How long the card waits at the edge of the screen before the page turns, in ms. */
const TURN_AFTER = 550;
/** Each later turn waits longer than the page takes to turn, so pages can be counted as they go by. */
const TURN_AGAIN = 850;
const TICK = 30;

type Options = {
  grid: PageGrid;
  /** Width of the page and size of the window. */
  pageW: number;
  width: number;
  height: number;
  /** Page open now and how many there are. */
  page: () => number;
  pageCount: number;
  turnTo: (page: number) => void;
  /** Where the screen is scrolled to, and how to scroll it. */
  scroll: () => number;
  scrollTo: (y: number) => void;
  onDrop: (from: number, to: number) => void;
  /** Held and let go without moving. */
  onHold: (index: number) => void;
};

type Held = { from: number; taken: boolean; startX: number; startY: number; scroll0: number; dx: number; dy: number; fingerX: number; fingerY: number; over: number; edge: number; edgeSince: number; turned: boolean };

/**
 * Takes a pocket of the binder to another one with the finger: hold it, then drag. The page turns
 * while the card waits at a side of the screen, and the screen scrolls when it waits at the top or
 * the bottom.
 *
 * The pocket is picked up by its own long press, and the page takes the touch over on the first
 * move (`claims`), so the same finger goes on without being lifted.
 */
export function usePocketDrag(options: Options) {
  const opt = useRef(options);
  opt.current = options;
  const held = useRef<Held | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [ghost] = useState(() => new Animated.ValueXY());
  // What the screen draws: the pocket held and the one it would go to.
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    held.current = null;
    setDrag(null);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  /** Puts the card under the finger and finds the pocket below its middle. */
  const follow = useCallback(() => {
    const h = held.current;
    if (!h) return { x: 0, y: 0 };
    const { grid, page, scroll } = opt.current;
    const x = h.startX + h.dx;
    const y = h.startY + h.dy + scroll() - h.scroll0;
    ghost.setValue({ x, y });
    const over = page() * grid.pockets + pocketAt(x + grid.pocketW / 2, y + grid.pocketH / 2, grid);
    if (over !== h.over) {
      h.over = over;
      setDrag({ from: h.from, over });
    }
    return { x, y };
  }, [ghost]);

  const tick = useCallback(() => {
    const h = held.current;
    if (!h?.taken) return;
    const { grid, pageW, width, height, page, pageCount, turnTo, scroll, scrollTo } = opt.current;
    const { x, y } = follow();
    // At a side: the finger by the edge of the screen, or the card well out of the page.
    const out = grid.pocketW * 0.3;
    const edge = h.fingerX < 24 || x < -out ? -1 : h.fingerX > width - 24 || x + grid.pocketW > pageW + out ? 1 : 0;
    const now = Date.now();
    if (edge !== h.edge) {
      h.edge = edge;
      h.edgeSince = now;
      h.turned = false;
    } else if (edge && now - h.edgeSince > (h.turned ? TURN_AGAIN : TURN_AFTER)) {
      const next = page() + edge;
      h.edgeSince = now;
      h.turned = true;
      if (next >= 0 && next < pageCount) {
        turnTo(next);
        follow();
      }
    }
    // Rows out of sight: only while there is page left on that side.
    const pageH = pocketCorner(grid.pockets - 1, grid).y + grid.pocketH;
    if (h.fingerY < 110 && y > 0) scrollTo(Math.max(0, scroll() - 12));
    else if (h.fingerY > height - 90 && y + grid.pocketH < pageH) scrollTo(scroll() + 12);
  }, [follow]);

  const lift = useCallback((index: number, e: GestureResponderEvent) => {
    const { grid, scroll } = opt.current;
    const { x, y } = pocketCorner(index % grid.pockets, grid);
    held.current = { from: index, taken: false, startX: x, startY: y, scroll0: scroll(), dx: 0, dy: 0, fingerX: e.nativeEvent.pageX, fingerY: e.nativeEvent.pageY, over: index, edge: 0, edgeSince: 0, turned: false };
    ghost.setValue({ x, y });
    setDrag({ from: index, over: index });
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(tick, TICK);
  }, [ghost, tick]);

  /** The finger left the pocket: it is the end only if the page did not take the touch. */
  const letGo = useCallback(() => {
    const h = held.current;
    if (!h || h.taken) return;
    stop();
    opt.current.onHold(h.from);
  }, [stop]);

  /** The page asks at every move whether the touch is a pocket being dragged. */
  const claims = useCallback(() => {
    if (!held.current) return false;
    held.current.taken = true;
    return true;
  }, []);

  const active = useCallback(() => !!held.current, []);

  const move = useCallback((g: PanResponderGestureState) => {
    const h = held.current;
    if (!h) return;
    Object.assign(h, { dx: g.dx, dy: g.dy, fingerX: g.moveX, fingerY: g.moveY });
    follow();
  }, [follow]);

  const drop = useCallback(() => {
    const h = held.current;
    if (!h) return;
    follow();
    stop();
    if (h.over !== h.from) opt.current.onDrop(h.from, h.over);
    // A finger held still trembles a little: that is a hold, not a drag.
    else if (Math.hypot(h.dx, h.dy) < 8) opt.current.onHold(h.from);
  }, [follow, stop]);

  return { drag, ghost, lift, letGo, claims, active, move, drop, cancel: stop };
}
