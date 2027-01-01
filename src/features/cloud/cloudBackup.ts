import { AppState } from 'react-native';
import { driveToken, forgetToken, phoneName } from '../../native/driveAccess';
import { useStore } from '../../store';
import { currentVersion } from '../../lib/updater';
import { fileTime } from '../../lib/format';
import { useQuotes } from '../quotes/quotes';
import { useOpenings } from '../openings/store';
import { useRecords } from '../insights/records';
import { useHistory } from '../insights/store';
import { applyBackup, phoneData } from '../settings/backup';
import { packBackup, readBackup } from '../settings/backupFile';
import { driveClient, DriveError, type Copy, type CopyInfo } from './drive';
import { readableDocs } from './readable';
import { QUIET, spare, waitFor } from './plan';
import { useCloud, useCloudBusy } from './store';

const drive = driveClient({ fetch: (url, init) => fetch(url, init), token: () => driveToken(false), forget: async (t) => void (await forgetToken(t)) });

const phoneInfo = (): CopyInfo => {
  const s = useStore.getState();
  return {
    cards: Object.values(s.owned).reduce((n, o) => n + o.qty, 0),
    decks: s.decks.length,
    binders: s.lists.length,
    phone: phoneName(),
    app: currentVersion(),
  };
};

/** A phone with nothing of the person's in it: its copy would say nothing, and could be taken for the real one. */
const isEmpty = (): boolean => {
  const s = useStore.getState();
  return !Object.keys(s.owned).length && !Object.keys(s.states).length && !s.decks.length && !useRecords.getState().money.length && !useRecords.getState().tournaments.length && !useOpenings.getState().openings.length;
};

/** Goes up at each change, to know whether something changed while a copy was being sent. */
let changes = 0;
let running: Promise<void> | undefined;

/** One thing at a time with Drive: a copy asked for while another is on its way waits for it. */
async function alone<T>(work: () => Promise<T>): Promise<T> {
  while (running) await running;
  let done = () => {};
  running = new Promise<void>((r) => (done = r));
  useCloudBusy.setState({ busy: true });
  try {
    return await work();
  } finally {
    running = undefined;
    useCloudBusy.setState({ busy: false });
    done();
  }
}

async function send(): Promise<void> {
  const before = changes;
  useCloud.setState({ triedAt: Date.now() });
  try {
    const { data, extras } = phoneData();
    const info = phoneInfo();
    const folder = await drive.folder();
    await Promise.all([
      packBackup(data, extras, true).then((zip) => drive.upload(folder, `Pokédeck ${fileTime()}.zip`, zip, info)),
      ...readableDocs(data, extras, Date.now()).map((d) => drive.write(folder, d.key, d.name, d.text)),
    ]);
  } catch (e) {
    const problem = e instanceof DriveError ? e : new DriveError('other', (e as Error).message);
    useCloud.setState({ problem: { kind: problem.problem, text: problem.message } });
    throw problem;
  }
  useCloud.setState({ lastAt: Date.now(), triedAt: undefined, problem: undefined, toldAt: undefined, dirty: changes !== before });
  // The copy is safe by now: old ones left behind only take space, and go the next time.
  try {
    for (const old of spare(await drive.list())) await drive.discard(old.id);
  } catch {
    // Next time.
  }
}

/** Makes a copy now, because the person asked. Throws with what to tell them. */
export async function backupNow(): Promise<void> {
  if (isEmpty()) throw new Error('O app ainda não tem cartas, decks nem registros para guardar.');
  await alone(send);
}

/**
 * Asks for the account and turns the backup on. Gives the copies that already are in the Drive, or
 * null when the person gave up. The first copy is not made here: whoever has a new phone may want
 * to restore before anything.
 */
export async function connectDrive(): Promise<Copy[] | null> {
  let token: string | null;
  try {
    token = await driveToken(true);
  } catch (e) {
    // 10 is how Play services says it does not know this app: the project at Google Cloud lacks its package and signature.
    if (/: 10$/.test((e as Error).message)) throw new Error('O Google não reconheceu o app. Falta cadastrar o Pokédeck no Google Cloud.');
    if (/: 7$/.test((e as Error).message)) throw new Error('Sem internet para falar com o Google.');
    throw e;
  }
  if (!token) return null;
  return alone(async () => {
    const [email, copies] = await Promise.all([drive.account(), drive.list()]);
    useCloud.setState({ on: true, email, dirty: true, problem: undefined, triedAt: undefined, toldAt: undefined });
    return copies;
  });
}

/** Stops the copies. The ones in the Drive stay there. */
export const disconnectDrive = (): void => void useCloud.setState({ on: false, dirty: false, email: undefined, problem: undefined, lastAt: undefined, triedAt: undefined, toldAt: undefined });

export const listCopies = (): Promise<Copy[]> => alone(() => drive.list());

/** Puts a copy in the place of what is on the phone, which is sent to Drive first. Gives what to tell the person. */
export const restoreCopy = (copy: Copy): Promise<string> =>
  alone(async () => {
    const bytes = await drive.download(copy.id);
    // Read before anything changes: a file that is no backup leaves the phone and the Drive as they are.
    const parsed = await readBackup(bytes, () => Promise.reject(new Error('Essa cópia não é um backup do Pokédeck.')));
    if (!isEmpty()) await send();
    return applyBackup(parsed);
  });

/** Makes copies by itself from now on, once everything was read from the phone. Returns the way to stop. */
export function keepInDrive(onStopped: (text: string) => void): () => void {
  const stores = [useStore, useQuotes, useOpenings, useRecords, useHistory, useCloud];
  const offs: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false;

  const plan = (atLeast: number) => {
    clearTimeout(timer);
    const wait = waitFor(useCloud.getState(), Date.now());
    if (wait !== undefined) timer = setTimeout(() => void run(false), Math.max(wait, atLeast));
  };

  const run = async (leaving: boolean) => {
    if (running || isEmpty() || waitFor(useCloud.getState(), Date.now(), leaving) !== 0) return;
    // Said on the settings screen; without internet it is only a matter of trying again.
    await alone(send).catch(() => undefined);
    if (AppState.currentState === 'active') plan(QUIET);
  };

  const changed = () => {
    changes++;
    if (!useCloud.getState().on) return;
    if (!useCloud.getState().dirty) useCloud.setState({ dirty: true });
    plan(QUIET);
  };

  /** Three days of changes with no copy are worth a word, once a day. */
  const tell = () => {
    const c = useCloud.getState();
    const day = 24 * 60 * 60_000;
    const now = Date.now();
    if (!c.on || !c.dirty || !c.problem || now - (c.lastAt ?? 0) < 3 * day || now - (c.toldAt ?? 0) < day) return;
    useCloud.setState({ toldAt: now });
    onStopped(c.problem.text);
  };

  const start = () => {
    if (started || !stores.every((s) => s.persist.hasHydrated())) return;
    started = true;
    offs.push(
      // Cards that only passed on the screen are in the store too, and are no change of the collection.
      useStore.subscribe((s, b) => {
        if (s.owned !== b.owned || s.states !== b.states || s.lists !== b.lists || s.decks !== b.decks || s.settings !== b.settings) changed();
      }),
      useQuotes.subscribe((s, b) => {
        if (s.liga !== b.liga || s.prints !== b.prints || s.pages !== b.pages || s.conds !== b.conds) changed();
      }),
      useOpenings.subscribe((s, b) => {
        if (s.openings !== b.openings) changed();
      }),
      useRecords.subscribe((s, b) => {
        if (s.money !== b.money || s.tournaments !== b.tournaments) changed();
      }),
      // Connecting, for the first time or again, is followed by a copy.
      useCloud.subscribe((s, b) => {
        if (s.on !== b.on || (b.problem && !s.problem)) plan(QUIET);
      }),
    );
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void run(true);
      else if (state === 'active') {
        tell();
        plan(QUIET / 6);
      }
    });
    offs.push(() => sub.remove(), () => clearTimeout(timer));
    tell();
    plan(QUIET / 6);
  };
  offs.push(...stores.map((s) => s.persist.onFinishHydration(start)));
  start();
  return () => offs.forEach((off) => off());
}
