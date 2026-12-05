import { DEFAULT_WA_ENGINE, WaConnectionModel, type WaConnectionDoc, type WaEngine } from '@modules/crm/whatsapp/whatsapp.model';
import { DEFAULT_ACCOUNT } from '@modules/crm/whatsapp/whatsapp.service';
import { engineRefuses, type Capability } from './capabilities/registry';
import type { OpenWaSettings } from './openwa.settings';

/**
 * The linked WhatsApp accounts as OpenWA tools see them: the same rows the CRM Lead Generator links
 * (one gateway session each). The gateway's session id stays on the server; tools name an account by
 * its id. Linking, logging out and removing accounts stay in CRM › WhatsApp.
 */

export interface OpenWaAccount {
  id: string;
  phone: string | null;
  name: string | null;
  status: string;
  is_primary: boolean;
  /** Closed to OpenWA tools in Tech › OpenWA › Settings. */
  blocked: boolean;
  /** The engine the account is linked on (whatsapp-web.js or baileys): it decides what it can run. */
  engine: string;
}

export interface ResolvedAccount {
  id: string;
  phone: string | null;
  status: string;
  sessionId: string;
  engine: WaEngine;
}

/** A lean row: one linked before engines existed has no engine field (it runs whatsapp-web.js). */
type StoredRow = Pick<WaConnectionDoc, 'key' | 'phone' | 'push_name' | 'status' | 'session_id'> & { engine?: WaEngine | null };
type Row = StoredRow & { engine: WaEngine };

const order = (a: Row, b: Row): number => Number(b.key === DEFAULT_ACCOUNT) - Number(a.key === DEFAULT_ACCOUNT);

async function rows(): Promise<Row[]> {
  const found = await WaConnectionModel.find().select('key phone push_name status session_id engine').sort({ created_at: 1, _id: 1 }).lean<StoredRow[]>();
  return found.map((row) => ({ ...row, engine: row.engine ?? DEFAULT_WA_ENGINE })).sort(order);
}

export async function listOpenWaAccounts(settings: OpenWaSettings): Promise<OpenWaAccount[]> {
  return (await rows()).map((row) => ({
    id: row.key,
    phone: row.phone ?? null,
    name: row.push_name || null,
    status: row.status ?? 'DISCONNECTED',
    is_primary: row.key === DEFAULT_ACCOUNT,
    blocked: settings.blocked_accounts.includes(row.key),
    engine: row.engine,
  }));
}

export type AccountLookup = { ok: true; account: ResolvedAccount } | { ok: false; code: 'ACCOUNT_NOT_FOUND' | 'ACCOUNT_BLOCKED'; message: string };

const resolved = (row: Row): ResolvedAccount => ({
  id: row.key,
  phone: row.phone ?? null,
  status: row.status ?? 'DISCONNECTED',
  sessionId: row.session_id ?? '',
  engine: row.engine,
});

/** True when the account's engine can run the capability (no capability: anything goes). */
const canRun = (row: Row, capability: Pick<Capability, 'engines'> | null): boolean => !capability || !engineRefuses(capability, row.engine);

/**
 * The other connected accounts open to OpenWA whose engine can run this capability, as `+phone (account id)`.
 * `firstEngine`, when known, is what the first gateway really runs: every account not on Baileys is on it.
 */
export async function accountsThatCanRun(
  capability: Pick<Capability, 'engines'>,
  settings: OpenWaSettings,
  { except = null, firstEngine = null }: { except?: string | null; firstEngine?: string | null } = {}
): Promise<string[]> {
  const engineOf = (row: Row) => (row.engine === 'baileys' ? row.engine : (firstEngine ?? row.engine));
  return (await rows())
    .filter((row) => row.key !== except && row.status === 'CONNECTED' && !settings.blocked_accounts.includes(row.key) && !engineRefuses(capability, engineOf(row)))
    .map((row) => (row.phone ? `+${row.phone} (account ${row.key})` : `account ${row.key}`));
}

/**
 * The account a call runs on: the one named, else the first connected one open to OpenWA whose engine
 * can run the capability, else the first connected open one, else the first open one. Never an
 * account the settings close. A named account is used as named, even when its engine cannot run the
 * capability: the runner then says so and names the accounts that can.
 */
export async function resolveAccount(id: string | null, settings: OpenWaSettings, capability: Pick<Capability, 'engines'> | null = null): Promise<AccountLookup> {
  const all = await rows();
  if (id) {
    const row = all.find((r) => r.key === id);
    if (!row) return { ok: false, code: 'ACCOUNT_NOT_FOUND', message: `No linked WhatsApp account is called ${id}. openwa_accounts lists them.` };
    if (settings.blocked_accounts.includes(row.key)) {
      return { ok: false, code: 'ACCOUNT_BLOCKED', message: `Account ${id} is closed to OpenWA tools (Tech › OpenWA › Settings).` };
    }
    return { ok: true, account: resolved(row) };
  }
  const open = all.filter((r) => !settings.blocked_accounts.includes(r.key));
  const connected = open.filter((r) => r.status === 'CONNECTED');
  const pick = connected.find((r) => canRun(r, capability)) ?? connected[0] ?? open[0];
  return pick
    ? { ok: true, account: resolved(pick) }
    : { ok: false, code: 'ACCOUNT_NOT_FOUND', message: 'No WhatsApp account is linked, or every one is closed to OpenWA tools. Link one in CRM › WhatsApp.' };
}
