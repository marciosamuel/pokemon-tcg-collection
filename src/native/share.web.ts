// Web stub so the app can run in a browser for automated UI checks.
export const Social = { Whatsapp: 'whatsapp' } as const;

type Options = { url?: string; urls?: string[]; message?: string; type?: string; filename?: string; social?: string; failOnCancel?: boolean };

const RNShare = {
  async shareSingle(_options: Options): Promise<void> {},
  async open(_options: Options): Promise<void> {},
};

export default RNShare;
