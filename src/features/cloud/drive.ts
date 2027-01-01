/**
 * The copies of the collection in the Google Drive of the person, through the Drive API (v3).
 * The app is only given the files it created, which stay in a folder the person sees.
 */

/** What a copy holds, kept beside the file so the list tells it without opening each one. */
export type CopyInfo = { cards: number; decks: number; binders: number; phone: string; app: string };
export type Copy = CopyInfo & { id: string; at: number; bytes: number };

/** `auth`: the person has to connect again. `offline`: no answer. `space`: their Drive is full. */
export type DriveProblem = 'auth' | 'offline' | 'space' | 'other';
export class DriveError extends Error {
  constructor(
    readonly problem: DriveProblem,
    message: string,
  ) {
    super(message);
  }
}

export type DriveDeps = {
  fetch: typeof fetch;
  /** A token, or null when the person has to give their consent (again). */
  token: () => Promise<string | null>;
  forget: (token: string) => Promise<void>;
};

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id';
const FOLDER = 'application/vnd.google-apps.folder';
/** The mark on what the app keeps there: names are the person's to change. */
const tagged = (kind: string) => `appProperties has { key='pokedeck' and value='${kind}' } and trashed = false`;

async function problemOf(res: Response): Promise<DriveError> {
  const body = await res.text().catch(() => '');
  if (/storageQuotaExceeded/.test(body)) return new DriveError('space', 'Seu Google Drive está sem espaço.');
  if (res.status === 401 || /insufficientPermissions|insufficientScopes/.test(body)) return new DriveError('auth', 'O acesso ao Google Drive venceu. Conecte de novo.');
  if (/accessNotConfigured|SERVICE_DISABLED/.test(body)) return new DriveError('other', 'A API do Google Drive não está ativada no projeto do Google Cloud.');
  return new DriveError('other', `O Google Drive respondeu com o erro ${res.status}.`);
}

export function driveClient({ fetch, token, forget }: DriveDeps) {
  const call = async (url: string, init: RequestInit = {}, again = true): Promise<Response> => {
    const key = await token();
    if (!key) throw new DriveError('auth', 'O app está sem acesso ao Google Drive. Conecte de novo.');
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${key}` } });
    } catch {
      throw new DriveError('offline', 'Sem resposta do Google Drive. Confira a internet.');
    }
    if (res.ok) return res;
    if (res.status === 401 && again) {
      await forget(key);
      return call(url, init, false);
    }
    throw await problemOf(res);
  };
  const json = async <T>(url: string, init?: RequestInit): Promise<T> => (await call(url, init)).json() as Promise<T>;
  const send = (method: string, body: object): RequestInit => ({ method, headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) });
  const search = <T>(q: string, fields: string) => json<{ files: T[] }>(`${API}/files?q=${encodeURIComponent(q)}&orderBy=${encodeURIComponent('createdTime desc')}&pageSize=100&fields=${encodeURIComponent(`files(${fields})`)}`).then((r) => r.files);

  /** Starts a new file and sends what is in it. Gives its id. */
  const create = async (meta: object, type: string, body: BodyInit): Promise<string> => {
    const to = (await call(UPLOAD, send('POST', meta))).headers.get('location');
    if (!to) throw new DriveError('other', 'O Google Drive não aceitou o envio.');
    return (await json<{ id: string }>(to, { method: 'PUT', headers: { 'Content-Type': type }, body })).id;
  };

  /** The folder of the app, made the first time. */
  const folder = async (): Promise<string> => {
    const [found] = await search<{ id: string }>(tagged('folder'), 'id');
    if (found) return found.id;
    return (await json<{ id: string }>(`${API}/files?fields=id`, send('POST', { name: 'Pokédeck', mimeType: FOLDER, appProperties: { pokedeck: 'folder' } }))).id;
  };

  return {
    folder,

    /** The account the copies go to. */
    account: async (): Promise<string> => (await json<{ user: { emailAddress?: string } }>(`${API}/about?fields=${encodeURIComponent('user(emailAddress)')}`)).user.emailAddress ?? '',

    /** The copies, the newest first. */
    list: async (): Promise<Copy[]> => {
      type Row = { id: string; createdTime: string; size?: string; appProperties?: Record<string, string> };
      const rows = await search<Row>(tagged('backup'), 'id,createdTime,size,appProperties');
      return rows.map(({ id, createdTime, size, appProperties: a = {} }) => ({
        id,
        at: Date.parse(createdTime),
        bytes: Number(size ?? 0),
        cards: Number(a.cards ?? 0),
        decks: Number(a.decks ?? 0),
        binders: Number(a.binders ?? 0),
        phone: a.phone ?? '',
        app: a.app ?? '',
      }));
    },

    /** Sends a copy. The file only shows up in Drive once all of it arrived. */
    upload: async (parent: string, name: string, bytes: Uint8Array, info: CopyInfo): Promise<string> => {
      const appProperties = { pokedeck: 'backup', cards: String(info.cards), decks: String(info.decks), binders: String(info.binders), phone: info.phone.slice(0, 60), app: info.app };
      return create({ name, mimeType: 'application/zip', parents: [parent], appProperties }, 'application/zip', bytes as unknown as BodyInit);
    },

    /** Writes a text file over the one of the same key, wherever the person put it, or makes it. */
    write: async (parent: string, key: string, name: string, text: string): Promise<void> => {
      const type = 'text/plain; charset=UTF-8';
      const [old] = await search<{ id: string }>(tagged(`text-${key}`), 'id');
      if (old) await call(`https://www.googleapis.com/upload/drive/v3/files/${old.id}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'Content-Type': type }, body: text });
      else await create({ name, mimeType: 'text/plain', parents: [parent], appProperties: { pokedeck: `text-${key}` } }, type, text);
    },

    download: async (id: string): Promise<Uint8Array> => new Uint8Array(await (await call(`${API}/files/${id}?alt=media`)).arrayBuffer()),

    /** To the bin of Drive, where the person can still take it back for 30 days. */
    discard: async (id: string): Promise<void> => void (await call(`${API}/files/${id}?fields=id`, send('PATCH', { trashed: true }))),
  };
}

export type DriveClient = ReturnType<typeof driveClient>;
