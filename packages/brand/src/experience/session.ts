import { fetchConfig, type ExperienceSettings } from './api';
import { Bag } from './bag';
import { moment, serverClock } from './clock';
import { hasLanding, showLanding } from './landing-shell';
import type { Disposer, WxConfig } from './types';

/**
 * One visit to one page: reads what the page is to show, hands it to the engine
 * (fetched only when there is something to draw), and reads it again when it is
 * due to change or the visitor comes back to a tab left alone. It never polls.
 */

/** Everybody's page is told of the same change; they do not all ask in the same second. */
const JITTER_MS = 5000;
/** The wait before asking again about a change that was due and has not come: the clocks differ a little. */
const RETRY_MS = 30_000;
/** A tab hidden for longer than this is asked about again when it is shown. */
const STALE_MS = 60_000;

/** What draws a page. Loaded on demand, so a page with nothing to show never fetches it. */
export interface Drawer {
  apply(config: WxConfig): void;
  dispose: Disposer;
}

export interface SessionOptions {
  settings: ExperienceSettings;
  path: string;
  /** The configuration the page began to fetch as it opened. */
  first: Promise<WxConfig>;
  loadDrawer: () => Promise<Drawer>;
  random?: () => number;
}

/** Runs a page; the returned function takes everything off it again. */
export function startSession({ settings, path, first, loadDrawer, random = Math.random }: SessionOptions): Disposer {
  const bag = new Bag();
  let drawer: Drawer | null = null;
  let loading: Promise<Drawer> | null = null;
  let waiting = new Bag();
  let hiddenAt: number | null = null;
  let askedFor: number | null = null;

  /** Looks once more when the answer is due to change, and only then. */
  const waitForChange = (config: WxConfig) => {
    waiting.dispose();
    waiting = new Bag();
    const at = moment(config.next_change_at);
    if (at === null) return;
    const now = serverClock(config.server_time);
    const wait = Math.max(at - now(), at === askedFor ? RETRY_MS : 0) + random() * JITTER_MS;
    waiting.after(wait, () => {
      askedFor = at;
      read(fetchConfig(settings, path));
    });
  };

  /** Takes everything off the page, down to its stylesheet. */
  const clear = () => {
    drawer?.dispose();
    drawer = null;
    loading = null;
  };

  const draw = async (config: WxConfig): Promise<void> => {
    if (config.items.length === 0) {
      clear();
      showLanding('missing');
      return;
    }
    loading ??= loadDrawer();
    drawer = await loading;
    if (bag.disposed) clear();
    else drawer.apply(config);
  };

  /** A refusal or a failure leaves the page exactly as it is. */
  async function read(answer: Promise<WxConfig>): Promise<void> {
    try {
      const config = await answer;
      if (bag.disposed) return;
      waitForChange(config);
      await draw(config);
    } catch (error) {
      console.warn('website experience was not loaded', error);
      if (drawer) return;
      loading = null;
      if (hasLanding()) showLanding('error');
    }
  }

  bag.on(document, 'visibilitychange', () => {
    const shown = document.visibilityState === 'visible';
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = shown ? null : Date.now();
    if (shown && away > STALE_MS) read(fetchConfig(settings, path));
  });
  bag.add(() => {
    waiting.dispose();
    clear();
  });
  read(first);
  return () => bag.dispose();
}
