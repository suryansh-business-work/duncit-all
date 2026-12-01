import type { Request } from 'express';
import { clientIpFrom, geoFromIp, parseUserAgent } from '../shortLink.analytics';

/**
 * What a request says about who made it: the device, the place, and whether it
 * was a person at all. Mail clients and security scanners open and click what
 * they carry before anybody reads it, and counting those would make every
 * campaign look better than it was. The address itself is never kept.
 */
export interface VisitorFacts {
  device_type: string;
  os: string;
  browser: string;
  country: string;
  region: string;
  city: string;
  /** A mail server, scanner or preview fetched it, not a person. */
  machine: boolean;
}

export interface VisitorInput {
  userAgent?: string | null;
  forwardedFor?: string | null;
  remoteAddress?: string | null;
}

/** Image proxies a reader's own mail app fetches through: a person opened it, but the device and place are the proxy's. */
const READER_PROXIES: readonly [RegExp, string][] = [
  [/GoogleImageProxy/i, 'Gmail'],
  [/YahooMailProxy/i, 'Yahoo Mail'],
];

/** Scanners that follow links and load pictures on their own, beyond the bots every click already knows. */
const SCANNERS = /barracuda|mimecast|proofpoint|symantec|fireeye|trendmicro|forcepoint|sophos|zscaler|safelinks|urldefense|python-requests|python-urllib|curl\/|wget\/|go-http-client|java\/|libwww|axios\/|node-fetch|okhttp\/\d/i;

/** Apple Mail loads every picture ahead of time, with this and nothing more as its name. */
const APPLE_PREFETCH = 'Mozilla/5.0';

const blank = { country: '', region: '', city: '' };

export function visitorFacts(input: VisitorInput): VisitorFacts {
  const agent = (input.userAgent ?? '').trim();
  const proxy = READER_PROXIES.find(([pattern]) => pattern.test(agent));
  if (proxy) return { device_type: 'UNKNOWN', os: 'Unknown', browser: proxy[1], ...blank, machine: false };
  const parsed = parseUserAgent(agent);
  const place = geoFromIp(clientIpFrom(input.forwardedFor, input.remoteAddress));
  return {
    ...parsed,
    country: place.country ?? '',
    region: place.region ?? '',
    city: place.city ?? '',
    machine: parsed.device_type === 'BOT' || agent === APPLE_PREFETCH || agent === '' || SCANNERS.test(agent),
  };
}

const firstHeader = (value: string | string[] | undefined): string | null => (Array.isArray(value) ? value[0] : value) ?? null;

export const visitorOf = (req: Pick<Request, 'headers' | 'socket'>): VisitorFacts =>
  visitorFacts({
    userAgent: firstHeader(req.headers['user-agent']),
    forwardedFor: firstHeader(req.headers['x-forwarded-for']),
    remoteAddress: req.socket?.remoteAddress ?? null,
  });

/** Faster than anybody reads: a scanner acts the moment a message lands. */
const TOO_SOON_MS = 3_000;

export const tooSoon = (sentAt: Date | null | undefined, at: Date): boolean =>
  Boolean(sentAt) && at.getTime() - (sentAt as Date).getTime() < TOO_SOON_MS;
