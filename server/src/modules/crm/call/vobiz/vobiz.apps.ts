import { accountPath, text, vobizError, vobizRequest, type VobizAuth } from './vobiz.client';
import type { HttpMethod, RemoteApp, RemoteAppInput, RemoteNumber, TelephonyProvider } from '../telephony/telephony.provider';

/**
 * Vobiz's Applications and Numbers API behind the carrier-neutral
 * {@link TelephonyProvider}:
 *   GET  /Account/{id}/Application/              list
 *   GET  /Account/{id}/Application/{app_id}/     read one
 *   POST /Account/{id}/Application/              create
 *   POST /Account/{id}/Application/{app_id}/     update
 *   GET  /Account/{id}/numbers                   numbers, paged
 *   POST /Account/{id}/numbers/{e164}/application   attach ({ application_id })
 *   DELETE the same path                         detach (the number stays on the account)
 * Deleting an application is never called.
 */

const NUMBERS_PER_PAGE = 100;
const MAX_NUMBER_PAGES = 20;

const method = (value: unknown): HttpMethod => (text(value).toUpperCase() === 'GET' ? 'GET' : 'POST');
const flag = (value: unknown): boolean => value === true || text(value).toLowerCase() === 'true';

export function toRemoteApp(raw: Record<string, unknown>): RemoteApp {
  return {
    id: text(raw.app_id) || text(raw.application_id) || text(raw.id),
    name: text(raw.app_name) || text(raw.name),
    answer: { url: text(raw.answer_url), method: method(raw.answer_method) },
    hangup: { url: text(raw.hangup_url), method: method(raw.hangup_method) },
    fallback: { url: text(raw.fallback_answer_url), method: method(raw.fallback_method) },
    publicUri: flag(raw.public_uri),
    defaultEndpointApp: flag(raw.default_endpoint_app),
  };
}

/** A list answer's rows, whichever key Vobiz puts them under. */
export function listOf(data: Record<string, unknown>, ...keys: string[]): Record<string, unknown>[] {
  for (const key of keys) {
    const value = data[key];
    if (Array.isArray(value)) return value.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object');
  }
  return [];
}

const body = (input: RemoteAppInput): Record<string, unknown> => ({
  app_name: input.name,
  answer_url: input.answer.url,
  answer_method: input.answer.method,
  hangup_url: input.hangup.url,
  hangup_method: input.hangup.method,
  fallback_answer_url: input.fallback.url,
  fallback_method: input.fallback.method,
  public_uri: input.publicUri,
  default_endpoint_app: input.defaultEndpointApp,
});

const numberPath = (auth: VobizAuth, number: string): string =>
  accountPath(auth, `/numbers/${encodeURIComponent(number.startsWith('+') ? number : `+${number}`)}/application`);

export function vobizProvider(auth: VobizAuth): TelephonyProvider {
  const appsPath = accountPath(auth, '/Application/');
  return {
    async listApps() {
      const res = await vobizRequest(auth, appsPath);
      if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz applications could not be read') };
      return { ok: true, value: listOf(res.data, 'objects', 'data', 'applications', 'items').map(toRemoteApp) };
    },
    async getApp(id) {
      const res = await vobizRequest(auth, accountPath(auth, `/Application/${encodeURIComponent(id)}/`));
      if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz could not read the application') };
      return { ok: true, value: toRemoteApp({ app_id: id, ...res.data }) };
    },
    async upsertApp(id, input) {
      const path = id ? accountPath(auth, `/Application/${encodeURIComponent(id)}/`) : appsPath;
      const res = await vobizRequest(auth, path, { json: body(input) });
      if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz refused the application') };
      const savedId = id ?? (text(res.data.app_id) || text(res.data.application_id));
      if (!savedId) return { ok: false, message: 'Vobiz saved the application but did not say its id' };
      return { ok: true, value: { id: savedId, ...input } };
    },
    async listNumbers() {
      const numbers: RemoteNumber[] = [];
      for (let page = 1; page <= MAX_NUMBER_PAGES; page++) {
        const res = await vobizRequest(auth, accountPath(auth, `/numbers?page=${page}&per_page=${NUMBERS_PER_PAGE}`));
        if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz numbers could not be read') };
        const rows = listOf(res.data, 'items', 'data', 'objects', 'numbers');
        numbers.push(...rows.map((row) => ({ number: text(row.e164) || text(row.number), appId: text(row.application_id) || null })));
        if (rows.length < NUMBERS_PER_PAGE) break;
      }
      return { ok: true, value: numbers };
    },
    async attachNumber(number, appId) {
      const res = await vobizRequest(auth, numberPath(auth, number), { json: { application_id: appId } });
      return res.ok ? { ok: true, value: true } : { ok: false, message: vobizError(res, 'Vobiz could not attach the number') };
    },
    async detachNumber(number) {
      const res = await vobizRequest(auth, numberPath(auth, number), { method: 'DELETE' });
      return res.ok ? { ok: true, value: true } : { ok: false, message: vobizError(res, 'Vobiz could not detach the number') };
    },
  };
}
