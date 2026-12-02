import { WaConnectionModel, type WaConnectionDoc } from '@modules/crm/whatsapp/whatsapp.model';
import { DEFAULT_ACCOUNT } from '@modules/crm/whatsapp/whatsapp.service';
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
}

export interface ResolvedAccount {
  id: string;
  phone: string | null;
  status: string;
  sessionId: string;
}

type Row = Pick<WaConnectionDoc, 'key' | 'phone' | 'push_name' | 'status' | 'session_id'>;

const order = (a: Row, b: Row): number => Number(b.key === DEFAULT_ACCOUNT) - Number(a.key === DEFAULT_ACCOUNT);

async function rows(): Promise<Row[]> {
  const found = await WaConnectionModel.find().select('key phone push_name status session_id').sort({ created_at: 1, _id: 1 }).lean<Row[]>();
  return [...found].sort(order);
}

export async function listOpenWaAccounts(settings: OpenWaSettings): Promise<OpenWaAccount[]> {
  return (await rows()).map((row) => ({
    id: row.key,
    phone: row.phone ?? null,
    name: row.push_name || null,
    status: row.status ?? 'DISCONNECTED',
    is_primary: row.key === DEFAULT_ACCOUNT,
    blocked: settings.blocked_accounts.includes(row.key),
  }));
}

export type AccountLookup = { ok: true; account: ResolvedAccount } | { ok: false; code: 'ACCOUNT_NOT_FOUND' | 'ACCOUNT_BLOCKED'; message: string };

const resolved = (row: Row): ResolvedAccount => ({
  id: row.key,
  phone: row.phone ?? null,
  status: row.status ?? 'DISCONNECTED',
  sessionId: row.session_id ?? '',
});

/**
 * The account a call runs on: the one named, else the first connected one that is open to OpenWA,
 * else the first open one. Never an account the settings close.
 */
export async function resolveAccount(id: string | null, settings: OpenWaSettings): Promise<AccountLookup> {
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
  const pick = open.find((r) => r.status === 'CONNECTED') ?? open[0];
  return pick
    ? { ok: true, account: resolved(pick) }
    : { ok: false, code: 'ACCOUNT_NOT_FOUND', message: 'No WhatsApp account is linked, or every one is closed to OpenWA tools. Link one in CRM › WhatsApp.' };
}
