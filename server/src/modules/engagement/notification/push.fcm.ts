import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { chunks } from '@utils/chunks';
import { parseServiceAccount, serviceAccountToken, type GoogleServiceAccount } from '@utils/googleServiceAccount';
import { inSequence } from '@utils/in-sequence';
import { outboundFetch } from '@utils/outboundFetch';
import { ttlCache } from '@utils/ttlCache';
import { DIRECT_TIMEOUT_MS, type DeviceNote, type DirectResult, type DirectSender } from './push.note';

/**
 * Android pushes straight to Firebase Cloud Messaging (HTTP v1), signed with
 * the project's own service account (Tech → Environment → Mobile push). The
 * message is data-only, in the keys the app's notification library reads: it
 * draws the notification itself, so a countdown can be added to it.
 */

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** Sends in flight at once; FCM v1 takes one message per request. */
const PARALLEL = 50;
/** Google's tokens last an hour; a new one is asked for before that. */
const accessTokens = ttlCache<string>(50 * 60_000, 2);

interface FcmProject {
  account: GoogleServiceAccount;
  projectId: string;
}

function readProject(json: string): FcmProject {
  const account = parseServiceAccount(json);
  const { project_id: projectId } = JSON.parse(json) as { project_id?: unknown };
  if (typeof projectId !== 'string' || !projectId) throw new Error('The service account key names no project_id.');
  return { account, projectId };
}

const dataOf = (note: DeviceNote): Record<string, string> => ({
  ...(note.title ? { title: note.title, message: note.body ?? '' } : {}),
  ...(note.tag ? { tag: note.tag } : {}),
  body: JSON.stringify(note.data),
});

interface FcmAnswer {
  error?: { status?: string; details?: { errorCode?: string }[] };
}

async function readAnswer(res: Response, project: FcmProject): Promise<DirectResult> {
  if (res.ok) return 'ok';
  const { error } = (await res.json().catch(() => ({}))) as FcmAnswer;
  if (error?.details?.some((detail) => detail.errorCode === 'UNREGISTERED')) return 'gone';
  if (res.status === 401) accessTokens.forget(project.account.client_email);
  logs.server.warn('notification', 'fcmSend', { msg: 'FCM refused a push', http_status: res.status, reason: error?.status });
  return 'failed';
}

async function sendOne(project: FcmProject, accessToken: string, token: string, note: DeviceNote): Promise<DirectResult> {
  try {
    const res = await outboundFetch('FCM push', `https://fcm.googleapis.com/v1/projects/${project.projectId}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      // No collapse_key: FCM throttles collapsed messages hard, and the app already replaces by tag.
      body: JSON.stringify({ message: { token, android: { priority: 'HIGH' }, data: dataOf(note) } }),
      signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS),
    });
    return await readAnswer(res, project);
  } catch (error) {
    logs.server.error('notification', 'fcmSend', { error, msg: 'FCM push failed' });
    return 'failed';
  }
}

/** The Android sender, or null when no usable Firebase service account is configured. */
export async function fcmSender(): Promise<DirectSender | null> {
  const json = (await getRuntimeEnvValue('FCM_SERVICE_ACCOUNT_JSON')).trim();
  if (!json) return null;
  let project: FcmProject;
  try {
    project = readProject(json);
  } catch (error) {
    logs.server.error('notification', 'fcmSender', { error, msg: 'FCM service account is unusable' });
    return null;
  }
  return async (phones, note) => {
    let accessToken: string;
    try {
      accessToken = await accessTokens.get(project.account.client_email, () =>
        serviceAccountToken(project.account, SCOPE)
      );
    } catch (error) {
      logs.server.error('notification', 'fcmSender', { error, msg: 'FCM sign-in failed' });
      return phones.map(() => 'failed');
    }
    const results = await inSequence(chunks(phones, PARALLEL), (chunk) =>
      Promise.all(chunk.map((phone) => sendOne(project, accessToken, phone.device_token as string, note)))
    );
    return results.flat();
  };
}
