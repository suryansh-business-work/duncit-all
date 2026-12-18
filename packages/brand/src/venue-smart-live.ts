/**
 * The Venue Smart lines on a website, decided as each page is served.
 *
 * The build writes every Venue Smart line, each marked with its flag
 * (venue-smart-html.ts). The site's Node HTML server (duncit.com's and the
 * partner site's server/main.ts) keeps the public flag list in memory, asks
 * for it again in the background, and takes out the lines whose flag is off
 * before it sends a marked page. So a flag
 * flipped in the Tech portal reaches the live page without a rebuild or a
 * deploy, and no request ever waits for the API.
 *
 * Until a list has been read, every flag counts as off, so a feature nobody
 * confirmed is never advertised. A refresh that fails keeps the last good list
 * and says so in the server log.
 */
import { WEBSITE_PUBLIC_FLAGS_QUERY, type PublicFlag } from './venue-smart';
import { hasVenueSmartMarkers, venueSmartHtml } from './venue-smart-html';

/**
 * How often the server reads the flags again. The API keeps the public flag
 * list in its response cache for up to a minute (REDIS_CACHE_TTL_SECONDS,
 * default 60), so a flip shows on the page within about 90 seconds at worst.
 */
export const VENUE_SMART_REFRESH_MS = 30 * 1000;

export interface VenueSmartFlagsData {
  publicFeatureFlags: PublicFlag[] | null;
}

/** One read of the flag list: its data and the error codes it named; null when the API could not be asked. */
export interface VenueSmartFlagsAnswer {
  data: VenueSmartFlagsData | null;
  codes: string[];
}

export interface VenueSmartLiveDeps {
  /** Sends the query to the API; the site server's GraphQL client. */
  ask: (query: string) => Promise<VenueSmartFlagsAnswer | null>;
  /** The server log. */
  warn: (message: string, details: Record<string, unknown>) => void;
}

export interface VenueSmartLive {
  /** Reads the flags once; true when a list came back and replaced the last one. */
  refresh: () => Promise<boolean>;
  /** The page with the lines whose flag is off taken out; a page without markers comes back as it was. */
  filter: (html: string) => string;
  /** Reads now and on every interval; returns the stop function. */
  keepFresh: (env?: Readonly<Record<string, string | undefined>>, refreshMs?: number) => () => void;
}

const KEPT = '[venue-smart] the feature flags could not be read; the last good list stays';

export function createVenueSmartLive({ ask, warn }: VenueSmartLiveDeps): VenueSmartLive {
  // Null until the first good read: every Venue Smart line stays hidden.
  let flags: readonly PublicFlag[] | null = null;

  const refresh = async (): Promise<boolean> => {
    let answer: VenueSmartFlagsAnswer | null;
    try {
      answer = await ask(WEBSITE_PUBLIC_FLAGS_QUERY);
    } catch (error) {
      warn(KEPT, { everLoaded: flags !== null, error: String(error) });
      return false;
    }
    const list = answer?.data?.publicFeatureFlags;
    if (!answer || answer.codes.length > 0 || !list) {
      warn(KEPT, { everLoaded: flags !== null, codes: answer?.codes ?? [] });
      return false;
    }
    flags = list;
    return true;
  };

  const keepFresh = (env: Readonly<Record<string, string | undefined>> = process.env, refreshMs = VENUE_SMART_REFRESH_MS): (() => void) => {
    if (!env.GRAPHQL_URL) {
      warn('[venue-smart] no GraphQL endpoint to read the feature flags from; every Venue Smart line stays hidden', {});
      return () => undefined;
    }
    // Never rejects: a failure is logged and the last good list stays.
    const run = (): void => {
      refresh();
    };
    run();
    const timer = setInterval(run, refreshMs);
    timer.unref();
    return () => clearInterval(timer);
  };

  return { refresh, filter: (html) => venueSmartHtml(html, flags), keepFresh };
}

/**
 * A reader for the built pages that carry Venue Smart markers: the page's HTML
 * when it does, null when it does not (the server then streams the file as
 * before). Each file is read once: a build's files never change under a
 * running server, so every later request costs a map lookup.
 */
export function markedPageReader(read: (filePath: string) => string): (filePath: string) => string | null {
  const pages = new Map<string, string | null>();
  return (filePath) => {
    if (!filePath.endsWith('.html')) return null;
    const known = pages.get(filePath);
    if (known !== undefined) return known;
    const html = read(filePath);
    const page = hasVenueSmartMarkers(html) ? html : null;
    pages.set(filePath, page);
    return page;
  };
}
