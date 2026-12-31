// Web stand-in for the screen check: there is no service and no notification in a browser, so what
// the app asked for is left in `__BEHIND__`. The app only quotes by itself with `smoke-auto` set.
type Seen = { held: boolean; told: string[]; notices: { title: string; cardId: string }[]; tap?: (cardId: string) => void };
const g = globalThis as { __BEHIND__?: Seen };
let turn = 0;
const seen = (): Seen => (g.__BEHIND__ ??= { held: false, told: [], notices: [] });

export const quotesAlone = (): boolean => !!localStorage.getItem('smoke-auto');

export async function hold(_title: string, text: string, _onLost: () => void): Promise<boolean> {
  if (!localStorage.getItem('smoke-auto')) return false;
  turn++;
  seen().held = true;
  seen().told.push(text);
  return true;
}
export const tell = (text: string, _value: number, _max: number): void => void seen().told.push(text);
export async function letGo(last: () => Promise<void>): Promise<void> {
  const mine = ++turn;
  await last();
  if (mine === turn) seen().held = false;
}
export const allowNotices = async (_ask: boolean): Promise<boolean> => true;
export const notice = async (title: string, _body: string, cardId: string): Promise<void> => void seen().notices.push({ title, cardId });
export const clearNotice = (): void => undefined;
export function onNoticeTap(open: (cardId: string) => void): () => void {
  seen().tap = open;
  return () => undefined;
}
