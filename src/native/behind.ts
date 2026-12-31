import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import BackgroundService from 'react-native-background-actions';

/**
 * Work that goes on with the app behind another one or the display locked. Android keeps the timers
 * and the hidden page of a minimized app running while a foreground service, which has to show a
 * notification, is on. It does not outlive the app: closed from the list of recent apps, all stops.
 */

const HOME = 'pokedeck://quote-all';
const CHANNEL = 'liga-check';

/** The app may quote by itself on this platform. */
export const quotesAlone = (): boolean => true;

let release: (() => void) | undefined;
let wanted = 0;
/** Said while the service was still starting. */
let pending: { text: string; value: number; max: number } | undefined;

/** Holds the app running. False when Android refused it (only an app in front may ask). */
export async function hold(title: string, text: string, onLost: () => void): Promise<boolean> {
  const turn = ++wanted;
  pending = undefined;
  BackgroundService.removeAllListeners();
  try {
    await BackgroundService.start(() => new Promise<void>((done) => (release = done)), {
      taskName: 'liga',
      taskTitle: title,
      taskDesc: text,
      taskIcon: { name: 'notification_icon', type: 'drawable' },
      color: '#FFCB05',
      linkingURI: HOME,
      foregroundServiceType: ['dataSync'],
    });
  } catch {
    return false;
  }
  if (turn !== wanted) return false;
  // Android ends the service after six hours in a day, or when it runs short of memory.
  BackgroundService.on('expiration', onLost);
  BackgroundService.on('stopped', onLost);
  const said = pending as { text: string; value: number; max: number } | undefined;
  if (said) tell(said.text, said.value, said.max);
  return BackgroundService.isRunning();
}

/** Says how far the work is, in the notification of the service. */
export function tell(text: string, value: number, max: number): void {
  pending = { text, value, max };
  if (BackgroundService.isRunning()) BackgroundService.updateNotification({ taskDesc: text, progressBar: { value, max } }).catch(() => undefined);
}

/** The longest the service waits for the last work, so that it never stays on for nothing. */
const LAST_WORK = 5000;

/**
 * Lets the app stop. `last` is done first, with the service still on: without it Android may freeze
 * an app out of sight at once, and what waited on a timer, as the saves do, would never happen.
 */
export async function letGo(last: () => Promise<void>): Promise<void> {
  const turn = ++wanted;
  const end = release;
  release = undefined;
  BackgroundService.removeAllListeners();
  // A turn of the loop later, so what the end of the work changes on its way out is there too.
  await new Promise((go) => setTimeout(go, 0));
  await Promise.race([last().catch(() => undefined), new Promise((go) => setTimeout(go, LAST_WORK))]);
  end?.();
  // Held again meanwhile: that service took the place of this one.
  if (turn === wanted) await BackgroundService.stop().catch(() => undefined);
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Whether notifications are allowed, asking the person when that was never answered. */
export async function allowNotices(ask: boolean): Promise<boolean> {
  try {
    // Android only offers the permission to an app that has a channel.
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Verificação da Liga', importance: AndroidImportance.HIGH });
    const now = await Notifications.getPermissionsAsync();
    if (now.granted || !ask || !now.canAskAgain) return now.granted;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** One notice at a time: a new one takes the place of the last. */
export async function notice(title: string, body: string, cardId: string): Promise<void> {
  if (!(await allowNotices(false))) return;
  await Notifications.scheduleNotificationAsync({ identifier: CHANNEL, content: { title, body, data: { cardId } }, trigger: { channelId: CHANNEL } }).catch(() => undefined);
}

export const clearNotice = (): void => void Notifications.dismissNotificationAsync(CHANNEL).catch(() => undefined);

/** Calls back with the card of the notice the person tapped, also when that tap opened the app. */
export function onNoticeTap(open: (cardId: string) => void): () => void {
  const read = (r: Notifications.NotificationResponse | null) => {
    const id = r?.notification.request.content.data?.cardId;
    if (typeof id !== 'string') return;
    Notifications.clearLastNotificationResponse();
    open(id);
  };
  read(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(read);
  return () => sub.remove();
}
