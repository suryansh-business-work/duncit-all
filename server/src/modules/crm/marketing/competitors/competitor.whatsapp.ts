import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import type { WaClient } from '@modules/crm/whatsapp/whatsapp.client';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';

/** How Competitors reaches WhatsApp: only to read groups a linked number is already in. */

export interface GroupReader {
  session: string;
  client: WaClient;
}

/** Whether a linked number is connected now. */
export const whatsappConnected = async (): Promise<boolean> => (await connectedAccounts()).length > 0;

/** The connected number that is in this group; null when that number is not connected. */
export async function groupReader(jid: string): Promise<GroupReader | null> {
  const group = await WaGroupModel.findOne({ connection_key: 'default', group_jid: jid }).select('accounts').lean();
  const phones = new Set((group?.accounts ?? []).map((account) => account.phone ?? '').filter(Boolean));
  const connected = await connectedAccounts();
  // A group extracted before its accounts were kept names nobody: the first linked number is asked.
  const conn = phones.size === 0 ? connected[0] : connected.find(({ phone }) => phones.has(phone ?? ''));
  return conn ? { session: conn.session_id, client: await gatewayClient() } : null;
}
