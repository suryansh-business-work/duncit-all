import { errorName, log } from './log.ts';
import { VERIFICATION, hostOf } from './meet/classify.ts';

/**
 * Whether the saved Chromium profile is still signed in to Google. The worker
 * only looks: signing in is done by a person (docker-login.sh), no password is
 * stored anywhere, and a verification page is reported, never answered.
 */
/** How often the worker looks again, besides at start and before a meeting. */
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

export type LoginState = 'SIGNED_IN' | 'LOGIN_REQUIRED' | 'VERIFICATION_REQUIRED' | 'UNKNOWN';

export interface LoginStatus {
  state: LoginState;
  checked_at: string | null;
}

/** Where opening accounts.google.com with the profile landed. */
export interface ProbedPage {
  url: string;
  text: string;
}

export type LoginProbe = () => Promise<ProbedPage>;

export interface LoginMonitorOptions {
  probe: LoginProbe;
  /** A meeting is using the profile: one profile, one browser. */
  busy: () => boolean;
  now: () => number;
}

export function loginStateOf({ url, text }: ProbedPage): LoginState {
  if (VERIFICATION.some((pattern) => pattern.test(text))) return 'VERIFICATION_REQUIRED';
  const host = hostOf(url);
  // A signed-in visit to accounts.google.com ends on the account's own page.
  if (host === 'myaccount.google.com') return 'SIGNED_IN';
  const signedOut = host === 'accounts.google.com' || (host === 'www.google.com' && new URL(url).pathname.startsWith('/account/about'));
  return signedOut ? 'LOGIN_REQUIRED' : 'UNKNOWN';
}

/** What a meeting that ended with this reason says about the sign-in. */
const REPORTED: Readonly<Partial<Record<string, LoginState>>> = {
  LOGIN_EXPIRED: 'LOGIN_REQUIRED',
  VERIFICATION_REQUIRED: 'VERIFICATION_REQUIRED',
};

export class LoginMonitor {
  private readonly options: LoginMonitorOptions;
  private last: LoginStatus = { state: 'UNKNOWN', checked_at: null };
  private running: Promise<void> | null = null;

  constructor(options: LoginMonitorOptions) {
    this.options = options;
  }

  status(): LoginStatus {
    return { ...this.last };
  }

  /** Looks now, unless a meeting holds the profile: then the last answer stands. */
  async check(): Promise<LoginStatus> {
    if (!this.running && !this.options.busy()) {
      this.running = this.look().finally(() => {
        this.running = null;
      });
    }
    await this.running;
    return this.status();
  }

  /** Looks now and then every six hours. Returns how to stop. */
  watch(): () => void {
    const look = (): void => {
      this.check().catch((error: unknown) => log.warn('login.check_failed', { name: errorName(error) }));
    };
    look();
    const timer = setInterval(look, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }

  /** Resolves once no check is using the profile. */
  idle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  report(code: string): void {
    const state = REPORTED[code];
    if (state) this.record(state);
  }

  private async look(): Promise<void> {
    try {
      this.record(loginStateOf(await this.options.probe()));
    } catch (error) {
      log.warn('login.check_failed', { name: errorName(error) });
    }
  }

  private record(state: LoginState): void {
    this.last = { state, checked_at: new Date(this.options.now()).toISOString() };
    log.info('login.checked', { state });
  }
}
