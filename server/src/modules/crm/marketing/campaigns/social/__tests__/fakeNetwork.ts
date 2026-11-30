import { outboundFetch } from '@utils/outboundFetch';
import type { SocialAccountHandle, SocialPlatform } from '../../../social/social.types';
import type { InsightAccount, InsightPost, Reading, SocialMetric } from '../insights/insight.types';

/**
 * A social network answering the insights calls. Every call goes through
 * `outboundFetch` (each suite mocks it), so a test lines up the answers in the
 * order they must be asked for, then reads back exactly what was asked.
 */
export const network = outboundFetch as jest.Mock;

const response = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  headers: new Headers(),
  json: async () => {
    if (body instanceof Error) throw body;
    return body;
  },
});

/** The network's next answer. */
export const answer = (body: unknown, status = 200) => network.mockResolvedValueOnce(response(status, body));

/** A refusal of Meta's: its error, with the codes it is told apart by. */
export const metaError = (code: number, message = 'refused', more: Record<string, unknown> = {}) => ({ error: { message, code, ...more } });

export const refuse = (status: number, body: unknown) => answer(body, status);

/** No answer at all. */
export const silence = () => network.mockRejectedValueOnce(new Error('socket closed'));

export const asked = (): URL[] => network.mock.calls.map((call: [string, string]) => new URL(call[1]));
export const query = (index: number): Record<string, string> => Object.fromEntries(asked()[index].searchParams);
export const paths = (): string[] => asked().map((url) => url.pathname);
export const header = (index: number, name: string): string | undefined => (network.mock.calls[index][2]?.headers as Record<string, string>)?.[name];

/** One metric of Graph's, as a lifetime value. */
export const metric = (name: string, value: unknown) => ({ name, period: 'lifetime', values: [{ value }] });

export const NOW = new Date('2026-11-30T12:00:00.000Z');
export const hoursAgo = (hours: number): Date => new Date(NOW.getTime() - hours * 3_600_000);

/** An open account of a network, with what it was granted. */
export function account(platform: SocialPlatform, scopes: readonly string[] = [], over: Partial<SocialAccountHandle> = {}): InsightAccount {
  return {
    handle: { provider: platform, platform, external_id: '9001', handle: 'duncit', access_token: 'tok', refresh_token: '', meta: {}, ...over },
    scopes,
    creds: { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.test/cb', version: 'v23.0' },
  };
}

export const post = (external_id: string, over: Partial<InsightPost> = {}): InsightPost => ({ external_id, published_at: hoursAgo(5), post_type: 'FEED', media_type: 'IMAGE', ...over });

/** The figures of a reading for one post, read off the map a provider answers with. */
export function of(readings: ReadonlyMap<string, Reading>, id: string): Reading {
  const reading = readings.get(id);
  if (!reading) throw new Error(`nothing was read of ${id}`);
  return reading;
}

/** Every metric that has neither a figure nor a reason: there must never be one. */
export const unexplained = (reading: Reading, metrics: readonly SocialMetric[]): SocialMetric[] =>
  metrics.filter((one) => reading.figures[one] === undefined && !reading.gaps[one]);
