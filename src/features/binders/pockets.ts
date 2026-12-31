/** What a pocket does when it is taken to another place: goes in there and the others shift, or the two change places. */
export type MoveMode = 'move' | 'swap';

/** The page of a binder on the screen, measured from its top left corner. */
export type PageGrid = { columns: number; pockets: number; pocketW: number; pocketH: number; gap: number; pad: number };

/** Ids of empty pockets start with "blank:"; the count keeps apart the ones made at the same moment. */
let made = 0;
export const blankId = () => `blank:${Date.now().toString(36)}${(made++).toString(36)}`;

/**
 * The pockets after the one at `from` is taken to `to`. A place past the last pocket is good too:
 * empty pockets fill the way there, so the card stays in the very pocket it was left on.
 */
export function movePocket(order: string[], from: number, to: number, mode: MoveMode): string[] {
  if (from === to || from < 0 || to < 0 || from >= order.length) return order;
  const out = [...order];
  if (mode === 'swap') {
    while (out.length <= to) out.push(blankId());
    [out[from], out[to]] = [out[to], out[from]];
    return out;
  }
  const [moved] = out.splice(from, 1);
  while (out.length < to) out.push(blankId());
  out.splice(to, 0, moved);
  return out;
}

/** Top left corner of a pocket of the page. */
export function pocketCorner(at: number, g: PageGrid): { x: number; y: number } {
  return { x: g.pad + (at % g.columns) * (g.pocketW + g.gap), y: g.pad + Math.floor(at / g.columns) * (g.pocketH + g.gap) };
}

/** The pocket of the page under a point; a point outside the page counts for the nearest pocket. */
export function pocketAt(x: number, y: number, g: PageGrid): number {
  const near = (v: number, size: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor((v - g.pad + g.gap / 2) / (size + g.gap))));
  const row = near(y, g.pocketH, Math.ceil(g.pockets / g.columns));
  return Math.min(g.pockets - 1, row * g.columns + near(x, g.pocketW, g.columns));
}
