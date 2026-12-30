// Web stub so the app can run in a browser for automated UI checks.
export const Social = { Whatsapp: 'whatsapp' } as const;

type Options = { url?: string; urls?: string[]; message?: string; type?: string; filename?: string; social?: string; failOnCancel?: boolean };

/** What was handed over, for the checks to look at. */
const note = (o: Options) => (globalThis as { __SHARED__?: string[][] }).__SHARED__?.push(o.urls ?? (o.url ? [o.url] : []));

const RNShare = {
  async shareSingle(options: Options): Promise<void> {
    note(options);
  },
  async open(options: Options): Promise<void> {
    note(options);
  },
};

export default RNShare;
