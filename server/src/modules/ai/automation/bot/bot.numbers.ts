import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import { waAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { getOpenWaSettings } from '@modules/platform/openwa/openwa.settings';
import { DEFAULT_AISENSY_ACCOUNT, listAisensyAccounts, notePhone } from '@modules/platform/aisensy/aisensy.accounts';
import { aisensyWallet } from '@modules/platform/aisensy/aisensy.insights';
import { AutomationFlowModel, type AutomationFlowFields, type WhatsappProvider } from '../automation.model';
import { WHATSAPP_WEBHOOK_PATH } from '../automation.options';
import { numbersOf, providerOf } from './bot.routing';

/**
 * The numbers a provider's bots can run on, each with the bots switched on for it.
 *
 * OpenWA numbers are the accounts linked in the CRM (the same numbers, shared);
 * AiSensy numbers are the Tech-portal main number plus the ones added in the
 * Agents portal. Nothing here returns a key — only whether each is set.
 */

type LeanFlow = Pick<AutomationFlowFields, 'name' | 'status' | 'provider' | 'numbers' | 'test_mode'> & { _id: unknown };

export interface BotOnNumber {
  id: string;
  name: string;
  status: string;
  test_mode: boolean;
}

export interface BotNumber {
  key: string;
  provider: WhatsappProvider;
  label: string;
  phone: string;
  /** CONNECTED, QR, DISCONNECTED… for OpenWA; READY or NEEDS_KEYS for AiSensy. */
  status: string;
  ready: boolean;
  engine: string;
  /** AiSensy: where this number's incoming-message webhook must point (the secret is added by hand). */
  webhook_url: string;
  bots: BotOnNumber[];
}

export interface BotNumbersOverview {
  provider: WhatsappProvider;
  numbers: BotNumber[];
  /** OpenWA: whether the gateway's events reach the server — without them no bot hears anything. */
  events_enabled: boolean;
  /** AiSensy: whether the webhook secret is set — without it every incoming message is refused. */
  webhook_secret_set: boolean;
}

async function botsByNumber(provider: WhatsappProvider): Promise<Map<string, BotOnNumber[]>> {
  const flows = await AutomationFlowModel.find({ channel: 'WHATSAPP' }).select('name status provider numbers test_mode').lean<LeanFlow[]>();
  const map = new Map<string, BotOnNumber[]>();
  for (const flow of flows.filter((row) => providerOf(row) === provider)) {
    const bot = { id: String(flow._id), name: flow.name, status: flow.status, test_mode: Boolean(flow.test_mode) };
    for (const key of numbersOf(flow)) map.set(key, [...(map.get(key) ?? []), bot]);
  }
  return map;
}

async function openWaNumbers(bots: Map<string, BotOnNumber[]>): Promise<BotNumber[]> {
  const accounts = await waAccounts.list({ refresh: false });
  return accounts.map((account, index) => ({
    key: account.key,
    provider: 'OPENWA',
    label: account.push_name || account.phone || `Account ${index + 1}`,
    phone: account.phone ?? '',
    status: account.status ?? 'DISCONNECTED',
    ready: account.status === 'CONNECTED',
    engine: account.engine ?? '',
    webhook_url: '',
    bots: bots.get(account.key) ?? [],
  }));
}

async function aisensyNumbers(bots: Map<string, BotOnNumber[]>): Promise<BotNumber[]> {
  const [accounts, { serverUrl }] = await Promise.all([listAisensyAccounts(), getUrlConfigs()]);
  const base = `${trimTrailingSlash(serverUrl)}${WHATSAPP_WEBHOOK_PATH}`;
  return accounts.map((account) => {
    const ready = account.has_api_key || account.has_project_key;
    return {
      key: account.key,
      provider: 'AISENSY',
      label: account.label,
      phone: account.phone,
      status: ready ? 'READY' : 'NEEDS_KEYS',
      ready,
      engine: '',
      webhook_url: account.key === DEFAULT_AISENSY_ACCOUNT ? base : `${base}/${account.key}`,
      bots: bots.get(account.key) ?? [],
    };
  });
}

export async function botNumbers(provider: WhatsappProvider): Promise<BotNumbersOverview> {
  const bots = await botsByNumber(provider);
  if (provider === 'OPENWA') {
    const [numbers, settings] = await Promise.all([openWaNumbers(bots), getOpenWaSettings()]);
    return { provider, numbers, events_enabled: settings.events_enabled !== false, webhook_secret_set: true };
  }
  const [numbers, secret] = await Promise.all([aisensyNumbers(bots), getRuntimeEnvValue('AISENSY_WEBHOOK_SECRET')]);
  return { provider, numbers, events_enabled: true, webhook_secret_set: Boolean(secret) };
}

/** Ask AiSensy what this number is: its phone, name, quality and tier. Keeps the phone on the row. */
export async function checkAisensyNumber(key: string) {
  const wallet = await aisensyWallet(key);
  await notePhone(key, wallet.number);
  return {
    key,
    phone: wallet.number,
    name: wallet.name,
    quality: wallet.quality,
    tier: wallet.tier,
    status: wallet.status,
    balance: wallet.balance,
    currency: wallet.currency,
  };
}
