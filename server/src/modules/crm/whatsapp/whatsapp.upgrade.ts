import { WaCommunityModel, WaConnectionModel, WaContactModel, WaGroupModel } from './whatsapp.model';
import { GATEWAY_ROW, loadGateway } from './whatsapp.gateway';

/**
 * What was stored before several accounts could be linked, brought up to date once per server start:
 * the gateway key is sealed, and everything extracted so far names the one account it came from.
 * Rows already up to date are left alone, so it is safe to run again.
 */
const KEY = 'default';
const NO_ACCOUNT = { connection_key: KEY, 'accounts.0': { $exists: false } };
const KNOWN = { $nin: ['', null] };

/** The account everything was extracted with while only one could be linked. */
async function onlyAccount(): Promise<string> {
  const contact = await WaContactModel.findOne({ connection_key: KEY, source_account: KNOWN })
    .sort({ extracted_at: -1 })
    .select('source_account')
    .lean();
  if (contact?.source_account) return contact.source_account;
  const conn = await WaConnectionModel.findOne({ key: GATEWAY_ROW }).select('phone').lean();
  return conn?.phone ?? '';
}

async function nameAccounts(): Promise<void> {
  await WaContactModel.updateMany({ ...NO_ACCOUNT, source_account: KNOWN }, [
    { $set: { accounts: [{ phone: '$source_account', is_my_contact: '$is_my_contact', is_blocked: '$is_blocked' }] } },
  ]);
  const phone = await onlyAccount();
  if (!phone) return;
  await Promise.all([
    WaGroupModel.updateMany(NO_ACCOUNT, [{ $set: { accounts: [{ phone, is_admin: '$is_admin' }] } }]),
    WaCommunityModel.updateMany(NO_ACCOUNT, { $set: { accounts: [{ phone }] } }),
  ]);
}

let done = false;

export async function upgradeStoredData(): Promise<void> {
  if (done) return;
  // Reading the gateway seals a key that was stored in the clear.
  await loadGateway();
  await nameAccounts();
  done = true;
}

/** Tests run it more than once. */
export const forgetUpgrade = (): void => {
  done = false;
};
