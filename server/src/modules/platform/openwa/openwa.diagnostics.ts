import { logs } from '@observability/log';
import type { WaClient } from '@modules/crm/whatsapp/whatsapp.client';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { baileysGatewayUrl } from '@modules/crm/whatsapp/whatsapp.routing';
import { errorMessage } from '@modules/crm/whatsapp/whatsapp.service';
import { CREATE_GROUP_OP, engineCanRun } from '@modules/crm/whatsapp/whatsapp.engines';
import { ASSESSED_VERSION, CAPABILITIES } from './capabilities/registry';
import { listOpenWaAccounts, type OpenWaAccount } from './openwa.accounts';
import { currentEngine } from './openwa.engine';
import { OpenWaEventModel } from './openwa.model';
import type { OpenWaSettings } from './openwa.settings';
import { webhookStates, type WebhookState } from './openwa.webhooks';

/**
 * One look at whether the gateway integration works end to end: the gateway answers, its version is
 * the one the registry was assessed against, which engine runs, the linked accounts, Duncit's webhook
 * on each, the last event received and the deliveries the gateway could not make.
 */

export type CheckState = 'OK' | 'WARN' | 'FAIL';

export interface DiagnosticCheck {
  key: string;
  state: CheckState;
  message: string;
}

/** One gateway (one engine): whether this stack runs it and whether it answers. */
export interface GatewayState {
  engine: string;
  configured: boolean;
  reachable: boolean;
  version: string | null;
  message: string;
}

export interface Diagnostics {
  checked_at: string;
  gateways: GatewayState[];
  reachable: boolean;
  gateway_version: string | null;
  assessed_version: string;
  version_drift: boolean;
  engine: string | null;
  unassessed: number;
  accounts: OpenWaAccount[];
  webhooks: WebhookState[];
  last_event_at: string | null;
  events_last_24h: number;
  delivery_failures: number | null;
  checks: DiagnosticCheck[];
}

const DAY_MS = 86_400_000;

async function gatewayVersion(client: WaClient): Promise<{ reachable: boolean; version: string | null; message: string }> {
  try {
    const answer = await client.call({ method: 'GET', path: '/health' });
    const version = (answer.data as { version?: unknown } | null)?.version;
    if (answer.status >= 300) return { reachable: false, version: null, message: answer.error ?? `HTTP ${answer.status}` };
    return { reachable: true, version: typeof version === 'string' ? version : null, message: 'The gateway answers.' };
  } catch (error) {
    return { reachable: false, version: null, message: errorMessage(error) || 'The gateway could not be reached.' };
  }
}

async function deliveryFailures(client: WaClient): Promise<number | null> {
  try {
    const answer = await client.call({ method: 'GET', path: '/webhooks/delivery-failures', query: { limit: 1000 } });
    return answer.status < 300 && Array.isArray(answer.data) ? answer.data.length : null;
  } catch (error) {
    logs.server.warn('platform.openwa', 'deliveryFailures', { error });
    return null;
  }
}

const check = (key: string, ok: boolean, okText: string, badText: string, bad: CheckState = 'FAIL'): DiagnosticCheck => ({
  key,
  state: ok ? 'OK' : bad,
  message: ok ? okText : badText,
});

/** The gateway on the Baileys engine, asked for its health when this stack runs one. */
async function baileysGateway(): Promise<GatewayState> {
  if (!baileysGatewayUrl()) {
    return { engine: 'baileys', configured: false, reachable: false, version: null, message: 'This stack runs no Baileys gateway (OPENWA_BAILEYS_INTERNAL_URL is not set).' };
  }
  const health = await gatewayVersion(await gatewayClient('baileys'));
  return { engine: 'baileys', configured: true, reachable: health.reachable, version: health.version, message: health.message };
}

/** A connected account whose engine can create WhatsApp groups. */
const canCreateGroups = (accounts: readonly OpenWaAccount[]): boolean =>
  accounts.some((account) => account.status === 'CONNECTED' && !account.blocked && engineCanRun(CREATE_GROUP_OP, account.engine));

function checksOf(d: Omit<Diagnostics, 'checks'>, gatewayMessage: string, baileys: GatewayState): DiagnosticCheck[] {
  const hooks = d.webhooks.filter((hook) => hook.status !== 'REGISTERED');
  const connected = d.accounts.filter((account) => account.status === 'CONNECTED').length;
  return [
    check('gateway', d.reachable, gatewayMessage, `The gateway does not answer: ${gatewayMessage}`),
    check('version', !d.version_drift, `Gateway ${d.gateway_version ?? 'version not reported'}, as assessed.`, `Gateway runs ${d.gateway_version}; the registry was assessed on ${d.assessed_version}. Run scripts/openwa-capabilities.mjs --write and assess the changes.`, 'WARN'),
    check('registry', d.unassessed === 0, 'Every gateway operation is assessed.', `${d.unassessed} gateway operations are not assessed yet.`, 'WARN'),
    check('engine', !!d.engine, `Engine: ${d.engine}.`, 'The gateway did not say which engine it runs; engine-only capabilities are tried as asked.', 'WARN'),
    check('baileys', baileys.reachable, `Baileys gateway answers${baileys.version ? ` (${baileys.version})` : ''}.`, `Baileys gateway: ${baileys.message}`, 'WARN'),
    check('groups', canCreateGroups(d.accounts), 'A connected account can create WhatsApp groups.', 'No connected account can create groups: WhatsApp Web no longer can. Link a number on the Baileys engine in CRM › WhatsApp › Accounts › Add account.', 'WARN'),
    check('accounts', connected > 0, `${connected} of ${d.accounts.length} linked accounts are connected.`, 'No linked account is connected; link one in CRM › WhatsApp.'),
    check('webhooks', d.webhooks.length > 0 && hooks.length === 0, 'Duncit’s webhook is registered on every account.', hooks.map((h) => [h.account_id, h.message].join(': ')).join(' ') || 'No account has a gateway session yet.', 'WARN'),
    check('events', d.events_last_24h > 0, `${d.events_last_24h} events in the last 24 hours.`, 'No event arrived in the last 24 hours; reactions and delivery ticks will be missing from history.', 'WARN'),
    check('deliveries', d.delivery_failures === 0, 'The gateway has no failed deliveries on record.', `${d.delivery_failures ?? 'Unknown number of'} deliveries failed; replay them with openwa_webhooks_list_redrive_delivery_failures.`, 'WARN'),
  ];
}

export async function diagnostics(settings: OpenWaSettings): Promise<Diagnostics> {
  const since = new Date(Date.now() - DAY_MS);
  const [accounts, newest, recent] = await Promise.all([
    listOpenWaAccounts(settings),
    OpenWaEventModel.findOne().sort({ received_at: -1 }).select('received_at').lean<{ received_at: Date }>(),
    OpenWaEventModel.countDocuments({ received_at: { $gte: since } }),
  ]);
  let client: WaClient | null = null;
  let clientError = '';
  try {
    client = await gatewayClient();
  } catch (error) {
    clientError = errorMessage(error) || 'The WhatsApp gateway is not set up.';
  }
  const health = client ? await gatewayVersion(client) : { reachable: false, version: null, message: clientError };
  const [engine, webhooks, failures] = client && health.reachable ? await Promise.all([currentEngine(client), webhookStates(), deliveryFailures(client)]) : [null, [], null];
  const first: GatewayState = { engine: engine ?? 'whatsapp-web.js', configured: !!client, reachable: health.reachable, version: health.version, message: health.message };
  const baileys = await baileysGateway();
  const base = {
    checked_at: new Date().toISOString(),
    gateways: [first, baileys],
    reachable: health.reachable,
    gateway_version: health.version,
    assessed_version: ASSESSED_VERSION,
    version_drift: !!health.version && health.version !== ASSESSED_VERSION,
    engine,
    unassessed: CAPABILITIES.filter((c) => c.status === 'UNASSESSED').length,
    accounts,
    webhooks,
    last_event_at: newest ? new Date(newest.received_at).toISOString() : null,
    events_last_24h: recent,
    delivery_failures: failures,
  };
  return { ...base, checks: checksOf(base, health.message, baileys) };
}
