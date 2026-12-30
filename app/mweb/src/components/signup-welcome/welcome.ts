/**
 * What signup tells the first screen of a new account. Carried as router state:
 * RN keeps the same two facts in its signup-welcome store.
 */
export interface SignupWelcome {
  /** An address still to be verified, when the account was made with one. */
  verifyEmail: string | null;
}

export const welcomeState = (verifyEmail: string | null) => ({ welcome: { verifyEmail } });

export const readWelcome = (state: unknown): SignupWelcome | null =>
  (state as { welcome?: SignupWelcome } | null)?.welcome ?? null;
