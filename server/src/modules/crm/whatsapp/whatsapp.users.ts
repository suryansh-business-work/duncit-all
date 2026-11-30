/**
 * Which Duncit account a WhatsApp number belongs to. Accounts keep the calling code and the number
 * apart, so a WhatsApp number (both in one) is split by its calling code first.
 */
import { UserModel } from '@modules/access/user/user.model';
import { toMatchedLeadUser, type MatchedLeadUser } from '@modules/crm/leadUserMatch/leadUserMatch';
import { inSequence } from '@utils/in-sequence';
import { loadMany, type CacheCarrier } from '@utils/request-cache';
import { inBatches } from './whatsapp.bulk';
import { splitPhone } from './whatsapp.country';

const USER_FIELDS = 'profile.first_name profile.last_name profile.profile_photo auth.email auth.phone activity';
/** Numbers per account query: long enough to be quick, short enough for one BSON document. */
const QUERY_CHUNK = 2_000;

type UserRow = Parameters<typeof toMatchedLeadUser>[0] & {
  auth?: { phone?: { number?: string | null; extension?: string | null } | null } | null;
};

const digits = (value: string | null | undefined): string => String(value ?? '').replaceAll(/\D/g, '');

/** An account's full number, as WhatsApp writes it. */
const fullNumber = (row: UserRow): string => digits(row.auth?.phone?.extension) + digits(row.auth?.phone?.number);

function readUsers(numbers: string[], fields: string): Promise<UserRow[]> {
  return UserModel.find({ 'auth.phone.number': { $in: numbers }, 'metadata.deleted_at': null })
    .select(fields)
    .sort({ _id: 1 })
    .lean<UserRow[]>()
    .exec();
}

/** Every given WhatsApp number that belongs to an account, with that account's row. */
async function usersByPhone(phones: readonly string[], fields: string): Promise<Map<string, UserRow>> {
  const numbers = [...new Set(phones.map((phone) => splitPhone(phone)?.number).filter((n): n is string => !!n))];
  const asked = new Set(phones);
  const found = new Map<string, UserRow>();
  const batches = await inSequence(inBatches(numbers, QUERY_CHUNK), (batch) => readUsers(batch, fields));
  // Oldest account first, so a number always resolves to the same account.
  for (const row of batches.flat()) {
    const phone = fullNumber(row);
    if (asked.has(phone) && !found.has(phone)) found.set(phone, row);
  }
  return found;
}

/** Account ids by WhatsApp number, for marking many contacts and leads at once. */
export async function duncitUserIds(phones: readonly string[]): Promise<Map<string, UserRow['_id']>> {
  const rows = await usersByPhone(phones, 'auth.phone');
  return new Map([...rows].map(([phone, row]) => [phone, row._id]));
}

/** The account behind one number, batched with every other number asked for in the same request tick. */
export async function matchedUserForPhone(carrier: CacheCarrier, phone: string | null | undefined): Promise<MatchedLeadUser | null> {
  if (!phone) return null;
  const found = await loadMany<UserRow>(carrier, 'crmWaMatchedUser', [phone], (keys) => usersByPhone(keys, USER_FIELDS));
  const row = found.get(phone);
  return row ? toMatchedLeadUser(row, 'PHONE') : null;
}
