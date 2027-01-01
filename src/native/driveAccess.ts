import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type DriveAccess = { token(ask: boolean): Promise<string | null>; forget(token: string): Promise<void> };
const native = requireOptionalNativeModule<DriveAccess>('DriveAccess');

/** The app can reach Google Drive on this phone. */
export const hasDrive = (): boolean => !!native;

/** A token to the files the app keeps in the Drive of the person; null without their consent, which is only asked for with `ask`. */
export const driveToken = async (ask: boolean): Promise<string | null> => (native ? native.token(ask) : null);

/** Drops a token Drive no longer takes, so the next one is new. */
export const forgetToken = async (token: string): Promise<void> => native?.forget(token);

/** The phone a copy was made on. */
export function phoneName(): string {
  const { Brand, Model } = Platform.constants as { Brand?: string; Model?: string };
  return [Brand && !Model?.toLowerCase().startsWith(Brand.toLowerCase()) ? Brand[0].toUpperCase() + Brand.slice(1) : '', Model].filter(Boolean).join(' ') || 'Android';
}
