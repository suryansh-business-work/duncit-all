import http2 from 'node:http2';
import jwt from 'jsonwebtoken';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { applePrivateKeyPem } from '@modules/access/auth/auth.apple';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { configuredIdentifier } from '@modules/platform/appBuild/appRegistry';
import { logs } from '@observability/log';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { ttlCache } from '@utils/ttlCache';
import { DIRECT_TIMEOUT_MS, type DeviceNote, type DevicePhone, type DirectResult, type DirectSender } from './push.note';

/**
 * iPhone pushes straight to Apple (APNs over HTTP/2), signed with the account's
 * .p8 key (Tech → Environment → Mobile push). Each app is addressed by its own
 * bundle ID. The app reads `body` for where a tap goes.
 */

const HOST = 'https://api.push.apple.com';
const PARALLEL = 100;
/** Apple refuses a provider token older than an hour, and one replaced more often than every 20 minutes. */
const providerTokens = ttlCache<string>(40 * 60_000, 2);

interface ApnsKey {
  key: string;
  keyId: string;
  teamId: string;
}

const value = async (name: string) => (await getRuntimeEnvValue(name)).trim();

async function readKey(): Promise<ApnsKey | null> {
  const [key, keyId, ownTeamId] = await Promise.all([
    value('APNS_AUTH_KEY_P8'),
    value('APNS_KEY_ID'),
    value('APNS_TEAM_ID'),
  ]);
  const teamId = ownTeamId || (await value('APPLE_TEAM_ID'));
  // Rebuilt because the portal's single-line box drops a .p8's newlines.
  return key && keyId && teamId ? { key: applePrivateKeyPem(key), keyId, teamId } : null;
}

const providerToken = ({ key, keyId, teamId }: ApnsKey) =>
  providerTokens.get(`${teamId}:${keyId}`, async () =>
    jwt.sign({ iss: teamId }, key, { algorithm: 'ES256', keyid: keyId })
  );

const payloadOf = (note: DeviceNote): string =>
  JSON.stringify({
    aps: {
      alert: { title: note.title, body: note.body },
      sound: 'default',
      ...(note.tag ? { 'thread-id': note.tag } : {}),
    },
    body: note.data,
  });

/** One request's answer: Apple's status and, on a refusal, its reason. */
interface ApnsAnswer {
  status: number;
  reason: string;
}

function reasonOf(text: string): string {
  try {
    return String((JSON.parse(text) as { reason?: unknown }).reason ?? '');
  } catch {
    return '';
  }
}

function request(session: http2.ClientHttp2Session, headers: http2.OutgoingHttpHeaders, payload: string): Promise<ApnsAnswer> {
  return new Promise((resolve, reject) => {
    const stream = session.request(headers);
    let status = 0;
    let text = '';
    stream.setEncoding('utf8');
    stream.setTimeout(DIRECT_TIMEOUT_MS, () => {
      stream.close();
      reject(new Error('APNs did not answer in time'));
    });
    stream.on('response', (answer) => {
      status = Number(answer[':status']);
    });
    stream.on('data', (chunk: string) => {
      text += chunk;
    });
    stream.on('end', () => resolve({ status, reason: reasonOf(text) }));
    stream.on('error', reject);
    stream.end(payload);
  });
}

/** A token Apple will never deliver to again. */
const isGone = ({ status, reason }: ApnsAnswer) => status === 410 || reason === 'BadDeviceToken';

/** One push to one APNs token: an ordinary notification, or a Live Activity's. */
export interface ApnsPush {
  token: string;
  /** Whose bundle ID it is addressed to; the member app when left out. */
  app?: AppBuildApp | null;
  type: 'alert' | 'liveactivity';
  payload: string;
  /** Replaces the shown notification of the same value. */
  collapseId?: string | null;
}

export interface ApnsConnection {
  /** Never throws: a push that could not be sent is `failed`. */
  send(push: ApnsPush): Promise<DirectResult>;
  close(): void;
}

async function sendOne(session: http2.ClientHttp2Session, key: ApnsKey, push: ApnsPush): Promise<DirectResult> {
  try {
    const bundle = await configuredIdentifier(push.app ?? 'DUNCIT', 'IOS');
    if (!bundle) throw new Error(`No iOS bundle ID is set for ${push.app ?? 'DUNCIT'}`);
    const answer = await request(
      session,
      {
        ':method': 'POST',
        ':path': `/3/device/${encodeURIComponent(push.token)}`,
        authorization: `bearer ${await providerToken(key)}`,
        'apns-topic': push.type === 'liveactivity' ? `${bundle}.push-type.liveactivity` : bundle,
        'apns-push-type': push.type,
        'apns-priority': '10',
        // Apple takes 64 bytes at most.
        ...(push.collapseId ? { 'apns-collapse-id': push.collapseId.slice(0, 64) } : {}),
      },
      push.payload
    );
    if (answer.status === 200) return 'ok';
    if (isGone(answer)) return 'gone';
    if (answer.status === 403) providerTokens.forget(`${key.teamId}:${key.keyId}`);
    logs.server.warn('notification', 'apnsSend', { msg: 'APNs refused a push', http_status: answer.status, reason: answer.reason });
    return 'failed';
  } catch (error) {
    logs.server.error('notification', 'apnsSend', { error, msg: 'APNs push failed' });
    return 'failed';
  }
}

/** Opens a connection to Apple, or null when the APNs key is not configured. Close it when done. */
export async function apnsConnector(): Promise<(() => ApnsConnection) | null> {
  const key = await readKey();
  if (!key) return null;
  return () => {
    const session = http2.connect(HOST);
    session.on('error', (error) => logs.server.error('notification', 'apnsSession', { error, msg: 'APNs connection failed' }));
    return { send: (push) => sendOne(session, key, push), close: () => session.close() };
  };
}

/** The iPhone sender, or null when the APNs key is not configured. */
export async function apnsSender(): Promise<DirectSender | null> {
  const connect = await apnsConnector();
  if (!connect) return null;
  return async (phones, note) => {
    const apns = connect();
    const toPush = (phone: DevicePhone): ApnsPush => ({
      token: phone.device_token as string,
      app: phone.app,
      type: 'alert',
      payload: payloadOf(note),
      collapseId: note.tag,
    });
    try {
      const results = await inSequence(chunks(phones, PARALLEL), (chunk) =>
        Promise.all(chunk.map((phone) => apns.send(toPush(phone))))
      );
      return results.flat();
    } finally {
      apns.close();
    }
  };
}
