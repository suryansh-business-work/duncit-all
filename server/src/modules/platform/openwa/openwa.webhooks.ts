import { inSequence } from '@utils/in-sequence';
import type { WaClient } from '@modules/crm/whatsapp/whatsapp.client';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { errorMessage } from '@modules/crm/whatsapp/whatsapp.service';
import { forgetEventAccounts } from './openwa.events';
import { webhookSecret } from './openwa.settings';

/**
 * Duncit's own webhook on every linked account: the gateway posts each event to the server, signed with
 * the secret only the server holds. Kept in step every few minutes (openwa.schedulers.ts) and from
 * Tech › OpenWA › Events: missing → created, present → its events and secret set again. Idempotent —
 * running it twice changes nothing the second time.
 *
 * The address is the server as the gateway container reaches it on the stack's network
 * (OPENWA_WEBHOOK_URL, set in deploy/docker-compose*.yml). Without it nothing is registered: a local
 * server is not reachable from a gateway.
 */

/** Every event, and the receipts '*' leaves out. */
export const WEBHOOK_EVENTS = ['*', 'message.receipt'] as const;
const RETRIES = 5;

export type WebhookStatus = 'CREATED' | 'UPDATED' | 'REGISTERED' | 'FAILED' | 'NOT_CONFIGURED';

export interface WebhookState {
  account_id: string;
  status: WebhookStatus;
  webhook_id: string | null;
  active: boolean | null;
  last_triggered_at: string | null;
  message: string | null;
}

interface GatewayWebhook {
  id?: string;
  url?: string;
  events?: string[];
  active?: boolean;
  lastTriggeredAt?: string | null;
}

export const webhookTarget = (): string => (process.env.OPENWA_WEBHOOK_URL ?? '').trim();

const sameEvents = (events: readonly string[] | undefined): boolean =>
  !!events && events.length === WEBHOOK_EVENTS.length && WEBHOOK_EVENTS.every((event) => events.includes(event));

async function listHooks(client: WaClient, sessionId: string): Promise<GatewayWebhook[]> {
  const answer = await client.call({ method: 'GET', path: `/sessions/${encodeURIComponent(sessionId)}/webhooks` });
  if (answer.status >= 300) throw new Error(answer.error ?? `HTTP ${answer.status}`);
  return Array.isArray(answer.data) ? (answer.data as GatewayWebhook[]) : [];
}

async function ensureOn(client: WaClient, account: { key: string; session_id: string }, url: string, secret: string): Promise<WebhookState> {
  const base = { account_id: account.key, webhook_id: null, active: null, last_triggered_at: null, message: null };
  try {
    const path = `/sessions/${encodeURIComponent(account.session_id)}/webhooks`;
    const ours = (await listHooks(client, account.session_id)).find((hook) => hook.url === url);
    const body = { url, events: [...WEBHOOK_EVENTS], secret, retryCount: RETRIES };
    const answer = ours?.id
      ? await client.call({ method: 'PUT', path: `${path}/${encodeURIComponent(ours.id)}`, body: { ...body, active: true } })
      : await client.call({ method: 'POST', path, body });
    if (answer.status >= 300) return { ...base, status: 'FAILED', message: answer.error ?? `HTTP ${answer.status}` };
    const saved = (answer.data ?? {}) as GatewayWebhook;
    let status: WebhookStatus = 'CREATED';
    if (ours) status = sameEvents(ours.events) && ours.active !== false ? 'REGISTERED' : 'UPDATED';
    return {
      ...base,
      status,
      webhook_id: saved.id ?? ours?.id ?? null,
      active: saved.active ?? true,
      last_triggered_at: ours?.lastTriggeredAt ?? null,
    };
  } catch (error) {
    return { ...base, status: 'FAILED', message: errorMessage(error) || 'The gateway could not be reached.' };
  }
}

/** The accounts with a gateway session (never a null or empty one: the query leaves those out). */
const sessionRows = () => WaConnectionModel.find({ session_id: { $nin: [null, ''] } }).select('key session_id').lean<{ key: string; session_id: string }[]>();

/** Register (or re-assert) the webhook on every account that has a gateway session, or only on the accounts named. */
export async function ensureWebhooks(only?: readonly string[]): Promise<WebhookState[]> {
  const rows = (await sessionRows()).filter((row) => !only || only.includes(row.key));
  const url = webhookTarget();
  if (!url) {
    const message = 'OPENWA_WEBHOOK_URL is not set on this server, so the gateway has nowhere to send events.';
    return rows.map((row) => ({ account_id: row.key, status: 'NOT_CONFIGURED', webhook_id: null, active: null, last_triggered_at: null, message }));
  }
  forgetEventAccounts();
  const [client, secret] = await Promise.all([gatewayClient(), webhookSecret()]);
  return inSequence(rows, (row) => ensureOn(client, row, url, secret));
}

/** What the gateway holds for each account, without changing anything. */
export async function webhookStates(): Promise<WebhookState[]> {
  const rows = await sessionRows();
  const url = webhookTarget();
  const client = await gatewayClient();
  return inSequence(rows, async (row) => {
    const base = { account_id: row.key, webhook_id: null, active: null, last_triggered_at: null, message: null };
    if (!url) return { ...base, status: 'NOT_CONFIGURED' as const, message: 'OPENWA_WEBHOOK_URL is not set on this server.' };
    try {
      const ours = (await listHooks(client, row.session_id)).find((hook) => hook.url === url);
      if (!ours) return { ...base, status: 'FAILED' as const, message: 'Duncit’s webhook is not registered on this account yet.' };
      return { ...base, status: 'REGISTERED' as const, webhook_id: ours.id ?? null, active: ours.active ?? null, last_triggered_at: ours.lastTriggeredAt ?? null };
    } catch (error) {
      return { ...base, status: 'FAILED' as const, message: errorMessage(error) || 'The gateway could not be reached.' };
    }
  });
}
