import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { parseServiceAccount, serviceAccountToken, type GoogleServiceAccount } from '@utils/googleServiceAccount';
import { ttlCache } from '@utils/ttlCache';
import {
  activeUsersNow,
  GA_SCOPE,
  listWebStreams,
  runReports,
  type GaReport,
  type GaRow,
  type GaStream,
} from './googleAnalytics.gateway';
import { GoogleAnalyticsSiteModel, type IGoogleAnalyticsSite, type TrackedWebsite } from './googleAnalytics.model';

/**
 * Where a website's Google Analytics numbers come from: the key in Tech >
 * Environment Variables > Google Analytics, and the property behind the tag the
 * website loads. Answers are kept for a few minutes, because Google meters
 * reports per property and the page is opened far more often than they change.
 */

export const GA_ENV_CATEGORY = 'GOOGLE_ANALYTICS';

const MINUTE = 60_000;
/** Google's tokens last an hour. */
const tokens = ttlCache<string>(50 * MINUTE, 4);
const streams = ttlCache<GaStream[]>(10 * MINUTE, 4);
const reports = ttlCache<GaRow[][]>(5 * MINUTE, 100);
const activeNow = ttlCache<number>(MINUTE, 20);

export interface GaCredentials {
  account: GoogleServiceAccount | null;
  /** Why a key that is present cannot be used, credential-free. */
  problem: string;
}

export async function readGaCredentials(): Promise<GaCredentials> {
  const json = (await getRuntimeEnvValue('GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON')).trim();
  if (!json) return { account: null, problem: '' };
  try {
    return { account: parseServiceAccount(json), problem: '' };
  } catch (err) {
    return { account: null, problem: err instanceof Error ? err.message : String(err) };
  }
}

/** Something a person has to set up before there is anything to read. */
const notReady = (message: string) => new GraphQLError(message, { extensions: { code: 'FAILED_PRECONDITION' } });

/** Changes with the key, so a rotated one never reuses what the old one was told. */
const keyOf = (account: GoogleServiceAccount): string =>
  createHash('sha256').update(`${account.client_email}\n${account.private_key}`).digest('hex');

/** The stream a tag reports to; the list is read again once, in case access was only just given. */
async function streamOf(key: string, token: string, measurementId: string): Promise<GaStream | null> {
  const find = async () =>
    (await streams.get(key, () => listWebStreams(token))).find((stream) => stream.measurementId === measurementId) ?? null;
  const known = await find();
  if (known) return known;
  streams.forget(key);
  return find();
}

/** A property that can be asked, and the token to ask it with. */
export interface GaProperty {
  token: string;
  /** `properties/123456789` */
  property: string;
}

/** The property behind a website's tag. Throws, saying what to set up, when there is none to read. */
export async function gaPropertyOf(site: TrackedWebsite): Promise<GaProperty> {
  const tag = await GoogleAnalyticsSiteModel.findOne({ site }).lean<Pick<IGoogleAnalyticsSite, 'measurement_id'>>();
  if (!tag) throw notReady('This website has no Google Analytics tag yet. Add one in Analytics > Google Analytics > Website tags.');
  const { account, problem } = await readGaCredentials();
  if (!account) {
    throw notReady(problem || 'Google Analytics is not connected. Add its service account key in Tech > Environment Variables > Google Analytics.');
  }
  const key = keyOf(account);
  const token = await tokens.get(key, () => serviceAccountToken(account, GA_SCOPE));
  const stream = await streamOf(key, token, tag.measurement_id);
  if (!stream) {
    throw notReady(
      `${account.client_email} cannot read the Google Analytics property of ${tag.measurement_id}. In Google Analytics > Admin > Property access management, add it as a Viewer.`
    );
  }
  return { token, property: stream.property };
}

/** The reports' rows, in the order asked. */
export const gaReports = ({ token, property }: GaProperty, asked: readonly GaReport[]): Promise<GaRow[][]> =>
  reports.get(`${property}:${JSON.stringify(asked)}`, () => runReports(token, property, asked));

/** People on the website right now. */
export const gaActiveNow = ({ token, property }: GaProperty): Promise<number> =>
  activeNow.get(property, () => activeUsersNow(token, property));
