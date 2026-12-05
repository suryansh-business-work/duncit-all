import { logs } from '@observability/log';
import { isSealed, openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { WaConnectionModel, type WaEngine } from './whatsapp.model';
import { createWaClient, createWaClientWithKeys, type WaClient } from './whatsapp.client';
import { masterKeyCandidates } from './whatsapp.keys';
import { baileysClient, routedClient } from './whatsapp.routing';

/**
 * Where the OpenWA gateway is, and the key the server talks to it with. Nobody types either: the
 * address is the stack's own (OPENWA_INTERNAL_URL, else the one saved before), and the key is minted
 * with the gateway's master key, sealed in the database (AES-256-GCM) and never sent to a browser.
 * The whatsapp-web.js gateway carries most accounts, so both are kept once, on the first account's
 * row; the Baileys gateway uses the master key only (whatsapp.routing.ts).
 */
export const GATEWAY_ROW = 'default';
/** Name shown in the gateway's key list for the key the CRM mints. */
const GENERATED_KEY_NAME = 'Duncit CRM';

export interface Gateway {
  baseUrl: string;
  apiKey: string;
}

/** A stored key in the clear; '' when it was sealed on another stack, so the master key is used instead. */
export function openGatewayKey(stored: string | null | undefined): string {
  try {
    return openToken(stored);
  } catch (error) {
    logs.server.warn('crm.whatsapp', 'openGatewayKey', { error });
    return '';
  }
}

export const sealGatewayKey = (plain: string): string => sealToken(plain.trim());

export async function loadGateway(): Promise<Gateway> {
  const row = await WaConnectionModel.findOne({ key: GATEWAY_ROW }).select('base_url api_key').lean();
  const stored = row?.api_key ?? '';
  // A key saved before keys were sealed is sealed the first time it is read.
  if (stored && !isSealed(stored)) {
    await WaConnectionModel.updateOne({ key: GATEWAY_ROW, api_key: stored }, { $set: { api_key: sealGatewayKey(stored) } });
  }
  return { baseUrl: row?.base_url ?? '', apiKey: openGatewayKey(stored) };
}

/** True when there is an address to call and a key to call it with. */
export const gatewayReady = (gateway: Gateway): boolean =>
  (gateway.baseUrl !== '' || !!process.env.OPENWA_INTERNAL_URL) && (gateway.apiKey !== '' || masterKeyCandidates().length > 0);

/**
 * The gateway client. Without an engine it routes each session's calls to the gateway that holds
 * that session (whatsapp.routing.ts); with one it talks to that engine's gateway only, which is what
 * linking an account needs (its session is created there). The first gateway is called with the
 * stored key and, when it refuses that, the master key.
 */
export async function gatewayClient(engine?: WaEngine): Promise<WaClient> {
  if (engine === 'baileys') return baileysClient();
  const { baseUrl, apiKey } = await loadGateway();
  const primary = createWaClient(baseUrl, apiKey);
  return engine ? primary : routedClient(primary);
}

/** Mint an ADMIN key on the gateway with the given client and return it. */
export async function mintGatewayKey(client: WaClient): Promise<string> {
  const created = await client.createApiKey(GENERATED_KEY_NAME, 'admin');
  const apiKey = created?.apiKey ?? created?.api_key ?? created?.key;
  if (!apiKey) throw new Error('The gateway did not return an API key.');
  return String(apiKey);
}

/** The gateway still accepts the stored key. */
const keyWorks = (gateway: Gateway): Promise<boolean> =>
  createWaClientWithKeys(gateway.baseUrl, [gateway.apiKey])
    .validateKey()
    .then(() => true)
    .catch(() => false);

/**
 * Make sure a working key is stored: keep one the gateway still accepts, otherwise mint one from the
 * master key. Best effort — the client falls back to the master key, so a failure here never blocks
 * linking an account; it is logged for diagnosis.
 */
export async function ensureGatewayKey(): Promise<void> {
  const gateway = await loadGateway();
  const masters = masterKeyCandidates();
  if (masters.length === 0) return;
  if (gateway.apiKey && (await keyWorks(gateway))) return;
  try {
    const minted = await mintGatewayKey(createWaClientWithKeys(gateway.baseUrl, masters));
    await WaConnectionModel.updateOne({ key: GATEWAY_ROW }, { $set: { api_key: sealGatewayKey(minted) } }, { upsert: true });
  } catch (error) {
    logs.server.warn('crm.whatsapp', 'ensureGatewayKey', { error });
  }
}
