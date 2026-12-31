/** In the browser, where the app only runs for tests, the check of the screens says what Google would answer. */
const test = () => (globalThis as { __DRIVE_TOKEN__?: (ask: boolean) => string | null }).__DRIVE_TOKEN__;

export const hasDrive = (): boolean => !!test();
export const driveToken = async (ask: boolean): Promise<string | null> => test()?.(ask) ?? null;
export const forgetToken = async (_token: string): Promise<void> => undefined;
export const phoneName = (): string => 'Navegador';
