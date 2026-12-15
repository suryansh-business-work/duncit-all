import { GraphQLError } from 'graphql';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { getWebhookBaseUrl } from '../webhookBase';
import { vobizAuth } from '../vobiz/vobiz.config';
import { vobizProvider } from '../vobiz/vobiz.apps';
import { hostProblem, serverEnvOf, type ServerEnv } from './hostGuard';
import { isTelephonyPurpose, purposeDefs, type TelephonyPurpose } from './purposes';
import { TelephonyAppModel } from './telephonyApp.model';
import type { RemoteApp, TelephonyProvider } from './telephony.provider';
import { appRow, defaultAppName, desiredRemote, diffApps, HOOKS, purposeFromUrl, type StoredApp, type TelephonyAppRow } from './telephonyApps.rows';

/**
 * The Tech portal's Vobiz applications. Nothing here reaches Vobiz on its own:
 * reads (import, check, numbers) only read, and a push or a number change runs
 * only when the person confirms it. Vobiz applications and numbers are never
 * deleted. Every write lands in the table change log through the model.
 */

/** Same rule as VOBIZ_APP_NAME in @duncit/regex (server/src imports no @duncit/* package). */
export const VOBIZ_APP_NAME = /^[A-Za-z0-9_-]{1,64}$/;
/** The purposes every environment shows a row for, saved or not. */
const DEFAULT_PURPOSES: TelephonyPurpose[] = ['crm_calls', 'inbound_support', 'ai_calls'];

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

async function vobizEntryId(): Promise<unknown> {
  const entry = await EnvEntryModel.findOne({ category: 'VOBIZ' }).sort({ is_default: -1, created_at: 1 }).select('_id').lean();
  if (!entry) throw bad('Add the Vobiz entry in Tech › Environment first');
  return entry._id;
}

async function provider(): Promise<TelephonyProvider> {
  const auth = await vobizAuth();
  if (!auth) throw bad('Vobiz is not configured: set its Auth ID and Auth Token first');
  return vobizProvider(auth);
}

const requireConfirm = (confirm: boolean | null | undefined, what: string) => {
  if (confirm !== true) throw bad(`${what} changes Vobiz: confirm it first`);
};

async function storedApps(): Promise<StoredApp[]> {
  return (await TelephonyAppModel.find({ provider: 'VOBIZ' }).sort({ created_at: 1 }).lean()) as unknown as StoredApp[];
}

async function findApp(id: string): Promise<StoredApp> {
  const app = (await TelephonyAppModel.findById(id).lean().catch(() => null)) as unknown as StoredApp | null;
  if (!app) throw bad('That application does not exist');
  return app;
}

const unsaved = (env: ServerEnv, purpose: TelephonyPurpose): StoredApp => ({
  _id: null,
  purpose,
  name: defaultAppName(env, purpose),
  stream: { enabled: purpose === 'ai_calls' },
});

export async function telephonyApps() {
  const baseUrl = await getWebhookBaseUrl();
  const env = serverEnvOf(baseUrl);
  const saved = await storedApps();
  const missing = DEFAULT_PURPOSES.filter((purpose) => !saved.some((app) => app.purpose === purpose)).map((purpose) => unsaved(env, purpose));
  return { env, base_url: baseUrl, purposes: purposeDefs(), apps: [...saved, ...missing].map((app) => appRow(app, baseUrl)) };
}

export interface TelephonyAppInput {
  id?: string | null;
  purpose: string;
  name: string;
  answer_override?: string | null;
  hangup_override?: string | null;
  fallback_override?: string | null;
  method?: string | null;
  public_uri?: boolean | null;
  default_endpoint_app?: boolean | null;
  recording_enabled?: boolean | null;
  stream_enabled?: boolean | null;
  ai_prompt_id?: string | null;
}

/** Why the application's URLs may not go to Vobiz from this server, or null. */
function urlProblem(app: StoredApp, baseUrl: string): string | null {
  const remote = desiredRemote(app, baseUrl);
  if (!remote.answer.url) return 'A custom application needs its Answer URL (Override)';
  for (const hook of HOOKS) {
    const url = remote[hook].url;
    const problem = url ? hostProblem(url, baseUrl) : null;
    if (problem) return problem;
  }
  return null;
}

export async function saveTelephonyApp(input: TelephonyAppInput): Promise<TelephonyAppRow> {
  if (!isTelephonyPurpose(input.purpose)) throw bad('Pick what the application is for');
  const name = input.name.trim();
  if (!VOBIZ_APP_NAME.test(name)) throw bad('The name may hold only letters, digits, - and _ (at most 64)');
  const method = input.method === 'GET' ? 'GET' : 'POST';
  const hook = (override?: string | null) => ({ method, override_url: (override ?? '').trim() });
  const fields = {
    purpose: input.purpose,
    name,
    answer: hook(input.answer_override),
    hangup: hook(input.hangup_override),
    fallback: hook(input.fallback_override),
    public_uri: input.public_uri === true,
    default_endpoint_app: input.default_endpoint_app === true,
    recording: { enabled: input.recording_enabled !== false },
    stream: { enabled: input.purpose === 'ai_calls' && input.stream_enabled !== false },
    ai_prompt_id: (input.ai_prompt_id ?? '').trim(),
  };
  const baseUrl = await getWebhookBaseUrl();
  const problem = urlProblem({ _id: null, ...fields }, baseUrl);
  if (problem) throw bad(problem);
  const saved = input.id
    ? await TelephonyAppModel.findByIdAndUpdate(input.id, { $set: fields }, { new: true, runValidators: true }).lean()
    : (await TelephonyAppModel.create({ ...fields, provider: 'VOBIZ', env_entry_id: await vobizEntryId() })).toObject();
  if (!saved) throw bad('That application does not exist');
  return appRow(saved as unknown as StoredApp, baseUrl);
}

const syncFields = (remote: RemoteApp | null, status: string, userId: string, message = '') => ({
  'sync.status': status,
  'sync.last_synced_at': new Date(),
  'sync.last_synced_by': userId,
  'sync.remote_snapshot': remote,
  'sync.message': message,
});

/** Brings every Vobiz application in: a known one updates its snapshot, a new one becomes a row. */
export async function importTelephonyApps(userId: string) {
  const carrier = await provider();
  const listed = await carrier.listApps();
  if (!listed.ok) throw bad(listed.message);
  const numbers = await carrier.listNumbers();
  const baseUrl = await getWebhookBaseUrl();
  const saved = await storedApps();
  let created = 0;
  for (const remote of listed.value) {
    const purpose = purposeFromUrl(remote.answer.url);
    const match = saved.find((app) => app.remote_app_id === remote.id) ?? saved.find((app) => !app.remote_app_id && purpose && app.purpose === purpose);
    const attached = numbers.ok ? numbers.value.filter((n) => n.appId === remote.id).map((n) => n.number) : undefined;
    if (match) {
      const status = diffApps(desiredRemote(match, baseUrl), remote).length ? 'drift' : 'in_sync';
      await TelephonyAppModel.updateOne(
        { _id: match._id },
        { $set: { remote_app_id: remote.id, ...(attached ? { attached_numbers: attached } : {}), ...syncFields(remote, status, userId) } }
      );
      continue;
    }
    const override = (url: string, method: string) => ({ method, override_url: purpose ? '' : url });
    await TelephonyAppModel.create({
      provider: 'VOBIZ',
      env_entry_id: await vobizEntryId(),
      purpose: purpose ?? 'custom',
      name: VOBIZ_APP_NAME.test(remote.name) ? remote.name : `imported-${remote.id}`.slice(0, 64),
      remote_app_id: remote.id,
      answer: override(remote.answer.url, remote.answer.method),
      hangup: override(remote.hangup.url, remote.hangup.method),
      fallback: override(remote.fallback.url, remote.fallback.method),
      public_uri: remote.publicUri,
      default_endpoint_app: remote.defaultEndpointApp,
      attached_numbers: attached ?? [],
      stream: { enabled: purpose === 'ai_calls' },
      sync: { status: 'in_sync', last_synced_at: new Date(), last_synced_by: userId, remote_snapshot: remote, message: '' },
    });
    created++;
  }
  return { imported: listed.value.length, created, ...(await telephonyApps()) };
}

/** Reads each pushed application back from Vobiz and marks it in sync, drifted or unreadable. */
export async function checkTelephonyApps(userId: string) {
  const carrier = await provider();
  const baseUrl = await getWebhookBaseUrl();
  for (const app of await storedApps()) {
    if (!app.remote_app_id) continue;
    const remote = await carrier.getApp(app.remote_app_id);
    const set = remote.ok
      ? syncFields(remote.value, diffApps(desiredRemote(app, baseUrl), remote.value).length ? 'drift' : 'in_sync', userId)
      : { 'sync.status': 'error', 'sync.message': remote.message, 'sync.last_synced_at': new Date(), 'sync.last_synced_by': userId };
    await TelephonyAppModel.updateOne({ _id: app._id }, { $set: set });
  }
  return telephonyApps();
}

/** What a push would change on Vobiz, read live, without changing anything. */
export async function previewTelephonyApp(id: string) {
  const app = await findApp(id);
  const baseUrl = await getWebhookBaseUrl();
  const env = serverEnvOf(baseUrl);
  let remote: RemoteApp | null = null;
  if (app.remote_app_id) {
    const read = await (await provider()).getApp(app.remote_app_id);
    if (!read.ok) throw bad(read.message);
    remote = read.value;
  }
  return {
    env,
    creates: !app.remote_app_id,
    problem: urlProblem(app, baseUrl),
    production_warning: env === 'production',
    changes: diffApps(desiredRemote(app, baseUrl), remote),
  };
}

/** Sends the application to Vobiz: creates it the first time, updates it after. Needs the person's yes. */
export async function pushTelephonyApp(id: string, confirm: boolean | null | undefined, userId: string): Promise<TelephonyAppRow> {
  requireConfirm(confirm, 'Pushing an application');
  const app = await findApp(id);
  const baseUrl = await getWebhookBaseUrl();
  const problem = urlProblem(app, baseUrl);
  if (problem) throw bad(problem);
  const desired = desiredRemote(app, baseUrl);
  const pushed = await (await provider()).upsertApp(app.remote_app_id ?? null, desired);
  if (!pushed.ok) {
    await TelephonyAppModel.updateOne({ _id: app._id }, { $set: { 'sync.status': 'error', 'sync.message': pushed.message } });
    throw bad(pushed.message);
  }
  const saved = await TelephonyAppModel.findByIdAndUpdate(
    app._id,
    { $set: { remote_app_id: pushed.value.id, ...syncFields(pushed.value, 'in_sync', userId) } },
    { new: true }
  ).lean();
  return appRow(saved as unknown as StoredApp, baseUrl);
}

export async function telephonyNumbers() {
  const listed = await (await provider()).listNumbers();
  if (!listed.ok) throw bad(listed.message);
  const apps = await storedApps();
  return listed.value.map((n) => {
    const app = apps.find((a) => a.remote_app_id && a.remote_app_id === n.appId);
    return { number: n.number, remote_app_id: n.appId, app_id: app ? String(app._id) : null, app_name: app?.name ?? null };
  });
}

export async function attachTelephonyNumber(number: string, appId: string, confirm: boolean | null | undefined) {
  requireConfirm(confirm, 'Attaching a number');
  const app = await findApp(appId);
  if (!app.remote_app_id) throw bad('Push the application to Vobiz before attaching a number');
  const done = await (await provider()).attachNumber(number, app.remote_app_id);
  if (!done.ok) throw bad(done.message);
  await TelephonyAppModel.updateMany({ attached_numbers: number }, { $pull: { attached_numbers: number } });
  await TelephonyAppModel.updateOne({ _id: app._id }, { $addToSet: { attached_numbers: number } });
  return telephonyNumbers();
}

/** Takes the number off its application; the number stays on the Vobiz account. */
export async function detachTelephonyNumber(number: string, confirm: boolean | null | undefined) {
  requireConfirm(confirm, 'Detaching a number');
  const done = await (await provider()).detachNumber(number);
  if (!done.ok) throw bad(done.message);
  await TelephonyAppModel.updateMany({ attached_numbers: number }, { $pull: { attached_numbers: number } });
  return telephonyNumbers();
}

export { findApp };
