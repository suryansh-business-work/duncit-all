import { BackHandler, InteractionManager, Linking, Platform } from 'react-native';
import {
  CLICKSTREAM_EVENTS,
  createFrustrationDetector,
  screenNameFromPath,
  type ClickstreamMicro,
  type ProductTracker,
} from '@duncit/user-core';
import { logs } from '@duncit/logs';

/**
 * Navigation signals on the member app, the twin of mWeb's
 * useNavigationTracking + useScreenLoad: how long each screen took to be
 * usable (its route change until the navigation animation and the work it
 * started have finished), going back and forth between the same screens, the
 * Android back button (excessive presses flagged), and the deep link or
 * campaign the app was opened by.
 */

type Track = ProductTracker['track'];

/** The query of a link, decoded by hand: React Native's URLSearchParams is incomplete. */
export function queryParams(url: string): Record<string, string> {
  const query = (url.split('#', 1)[0] ?? '').split('?')[1] ?? '';
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (!key) continue;
    try {
      params[decodeURIComponent(key)] = decodeURIComponent(value.split('+').join(' '));
    } catch {
      // A malformed escape: the parameter is skipped, never guessed.
    }
  }
  return params;
}

/**
 * The link's path with ids turned into `:id` — never the link itself, which
 * may carry a token. A web link drops its host; the app's own scheme has none
 * (`duncit://pods/42` is the path `/pods/42`).
 */
export function linkPath(url: string): string {
  const scheme = url.indexOf('://');
  if (scheme < 0) return screenNameFromPath(url);
  const rest = url.slice(scheme + 3);
  if (!url.startsWith('http')) return screenNameFromPath(`/${rest}`);
  const slash = rest.indexOf('/');
  return screenNameFromPath(slash >= 0 ? rest.slice(slash) : '/');
}

/** The campaign a link carries, or null when it carries none. Values are kept short; the server redacts again. */
export function campaignOf(url: string): ClickstreamMicro | null {
  const params = queryParams(url);
  const pick = (key: string) => params[key]?.slice(0, 80) || undefined;
  const found = {
    utm_source: pick('utm_source'),
    utm_medium: pick('utm_medium'),
    utm_campaign: pick('utm_campaign'),
    campaign_id: pick('campaign') ?? pick('cid'),
  };
  const micro: ClickstreamMicro = {};
  for (const [key, value] of Object.entries(found) as [keyof typeof found, string | undefined][]) {
    if (value) micro[key] = value;
  }
  return Object.keys(micro).length > 0 ? micro : null;
}

/** The app was opened by (or received) a link: deep_link_opened, and campaign_opened when it names one. */
export function trackLink(url: string | null, track: Track): void {
  if (!url) return;
  const campaign = campaignOf(url);
  const micro: ClickstreamMicro = { ...campaign, nav_source: campaign ? 'campaign' : 'deep_link' };
  const path = linkPath(url);
  track(CLICKSTREAM_EVENTS.deepLinkOpened, { path, micro });
  if (campaign) track(CLICKSTREAM_EVENTS.campaignOpened, { path, micro });
}

export function createScreenSignals(track: Track, now: () => number = Date.now) {
  const frustration = createFrustrationDetector({ now });
  return {
    /** A new screen is on top; `since` is when the change began (the launch for the first one). */
    changed(name: string, since: number = now()): void {
      InteractionManager.runAfterInteractions(() => {
        track(CLICKSTREAM_EVENTS.screenLoad, { durationMs: now() - since });
      });
      const signal = frustration.screen(name);
      if (signal) track(signal);
    },
  };
}

/** The Android back button and incoming links; returns the unsubscribe. */
export function watchNavigationInput(track: Track): () => void {
  const frustration = createFrustrationDetector();
  const back =
    Platform.OS === 'android'
      ? BackHandler.addEventListener('hardwareBackPress', () => {
          track(CLICKSTREAM_EVENTS.backPressed);
          const signal = frustration.back();
          if (signal) track(signal);
          // Observed only: navigation and the exit guard still handle the press.
          return false;
        })
      : null;
  Linking.getInitialURL()
    .then((url) => trackLink(url, track))
    .catch((error: unknown) => logs.mobileApp.warn('clickstream', 'initialUrl', { error }));
  const links = Linking.addEventListener('url', ({ url }) => trackLink(url, track));
  return () => {
    back?.remove();
    links.remove();
  };
}
