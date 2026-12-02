import type { EnvConfigReader, EnvConnectionResult } from '@modules/platform/envEntry/envEntry.connection';
import { getWebhookBaseUrl } from '../webhookBase';
import { placeVobizCall, vobizBalance, vobizPricing } from './vobiz.api';
import { VOBIZ_API_BASE, type VobizAuth } from './vobiz.client';

/**
 * The Tech portal's checks of one VOBIZ entry, against ITS OWN values (not
 * the default entry's): a connection test that reads the balance and price
 * tier and spends nothing, and a real test call.
 */

const authOf = (str: EnvConfigReader): VobizAuth | null => {
  const authId = str('auth_id').trim();
  const authToken = str('auth_token').trim();
  if (!authId || !authToken) return null;
  return { authId, authToken, apiBase: str('api_base_url').trim() || VOBIZ_API_BASE };
};

export async function vobizConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const auth = authOf(str);
  if (!auth) return { ok: false, message: 'Auth ID and Auth Token are required', details: [] };
  const currency = (str('currency').trim() || 'INR').toUpperCase();
  const [balance, pricing] = await Promise.all([vobizBalance(auth, currency), vobizPricing(auth).catch(() => null)]);
  if (!balance.ok) {
    const rejected = balance.status === 401 || balance.status === 403;
    return { ok: false, message: rejected ? `Vobiz rejected the credentials (HTTP ${balance.status})` : balance.message, details: [] };
  }
  const details = [`Available balance: ${balance.balance.available} ${balance.balance.currency}.`];
  if (pricing?.ratePerMinute != null) details.push(`Rate: ${pricing.ratePerMinute} ${pricing.currency || balance.balance.currency} per minute.`);
  if (!str('phone_number').trim()) details.push('No phone number yet: calls need a caller ID this account owns.');
  return { ok: true, message: 'Vobiz accepted the credentials', details };
}

/** The static greeting the test call plays (served by /vobiz/test-answer). */
export const TEST_CALL_LINE = 'This is a test call from the Duncit Tech portal. Goodbye.';

export async function vobizTestCall(str: EnvConfigReader, to: string): Promise<{ ok: boolean; message: string; data?: string }> {
  const auth = authOf(str);
  const from = str('phone_number').trim();
  if (!auth || !from) return { ok: false, message: 'Auth ID, Auth Token and phone number are required' };
  if (!to.trim()) return { ok: false, message: 'Recipient number is required' };
  const base = await getWebhookBaseUrl();
  const placed = await placeVobizCall(auth, {
    from,
    to: to.trim(),
    answerUrl: `${base}/vobiz/test-answer`,
    ringUrl: `${base}/vobiz/test-answer/status`,
    hangupUrl: `${base}/vobiz/test-answer/status`,
    timeLimit: 60,
  });
  return placed.ok ? { ok: true, message: `Call placed to ${to.trim()}`, data: placed.callUuid } : { ok: false, message: placed.message };
}
