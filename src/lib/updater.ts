import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

export const REPO = 'marciosamuel/pokemon-tcg-collection';

export type ReleaseInfo = { version: string; notes: string; apkUrl: string; size: number };

const parse = (v: string) => v.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);

export function isNewer(remote: string, local: string): boolean {
  const a = parse(remote);
  const b = parse(local);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}

export const currentVersion = () => Application.nativeApplicationVersion ?? '0.0.0';

export async function checkForUpdate(): Promise<ReleaseInfo | null> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub respondeu ${res.status}`);
  const rel = (await res.json()) as {
    tag_name: string;
    body?: string;
    assets: { name: string; browser_download_url: string; size: number }[];
  };
  const apk = rel.assets.find((a) => a.name.endsWith('.apk'));
  if (!apk) return null;
  const info = { version: rel.tag_name.replace(/^v/i, ''), notes: rel.body ?? '', apkUrl: apk.browser_download_url, size: apk.size };
  return isNewer(info.version, currentVersion()) ? info : null;
}

/** Download the APK and open Android's package installer. */
export async function downloadAndInstall(info: ReleaseInfo): Promise<void> {
  const dest = new File(Paths.cache, `pokedeck-${info.version}.apk`);
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(info.apkUrl, dest);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    type: 'application/vnd.android.package-archive',
  });
}
