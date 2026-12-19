import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { UserModel } from '@modules/access/user/user.model';
import { duplicatePhoneKey } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import { findLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { loadLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { isStrategicType, RECORD_LEAD_TYPE, type StrategicType } from '@modules/crm/strategic/strategic.constants';
import { linkLead, syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import type { PartnerRecord } from '@modules/crm/strategic/strategic.partners';
import { identityOf, loadProfile, loadProfiles, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import { distanceKm, type GeoPoint } from '@modules/platform/location/location.geo';
import type { LocationPrecision } from '@modules/crm/strategic/strategic.constants';

/**
 * Telling that two records are one business: the same phone, email or Instagram
 * account. Used to list a business once, and to know an onboarded partner's own
 * CRM lead. It only ever links records that exist; it never makes one.
 */

const phoneKeys = (phones: ReadonlyArray<string | null | undefined>) => phones.map(duplicatePhoneKey).filter(Boolean).map((key) => `phone:${key}`);
const emailKeys = (emails: ReadonlyArray<string | null | undefined>) => emails.map((email) => email?.trim().toLowerCase()).filter(Boolean).map((key) => `email:${key}`);

interface ContactRow {
  _id: unknown;
  phones: Array<string | null | undefined>;
  emails: Array<string | null | undefined>;
}

/** What a partner typed at onboarding, for many at once. A club gives nothing of its own: its admins answer for it. */
async function typedContacts(type: StrategicType, ids: readonly string[]): Promise<ContactRow[]> {
  if (type === 'HOST') {
    const rows = await HostModel.find({ _id: { $in: ids } }).select('phone email').lean<Array<{ _id: unknown; phone?: string; email?: string }>>();
    return rows.map((row) => ({ _id: row._id, phones: [row.phone], emails: [row.email] }));
  }
  if (type === 'VENUE') {
    const rows = await VenueModel.find({ _id: { $in: ids } }).select('owner_phone owner_email').lean<Array<{ _id: unknown; owner_phone?: string; owner_email?: string }>>();
    return rows.map((row) => ({ _id: row._id, phones: [row.owner_phone], emails: [row.owner_email] }));
  }
  return [];
}

interface AccountRow {
  _id: unknown;
  auth?: { email?: string | null; phone?: { number?: string | null } | null } | null;
  communication?: { whatsapp?: { number?: string | null } | null } | null;
}

/** The phone and email keys of a partner, by its id; none for one that is gone. */
export type KeysOfPartner = (id: string | null | undefined) => readonly string[];
const noKeys: KeysOfPartner = () => [];

/** Reads them for many partners in two queries, however many there are. */
export async function partnerKeys(type: StrategicType, partners: readonly PartnerRecord[]): Promise<KeysOfPartner> {
  if (partners.length === 0) return noKeys;
  const [typed, accounts] = await Promise.all([
    typedContacts(type, partners.map((partner) => partner.id)),
    UserModel.find({ _id: { $in: partners.flatMap((partner) => partner.user_ids) }, 'metadata.deleted_at': null })
      .select('auth.email auth.phone.number communication.whatsapp.number')
      .lean<AccountRow[]>(),
  ]);
  const keysOf = (row: ContactRow) => [...phoneKeys(row.phones), ...emailKeys(row.emails)];
  const ownOf = new Map(typed.map((row) => [String(row._id), keysOf(row)]));
  const accountOf = new Map(
    accounts.map((row) => [String(row._id), keysOf({ _id: row._id, phones: [row.auth?.phone?.number, row.communication?.whatsapp?.number], emails: [row.auth?.email] })])
  );
  const all = new Map(partners.map((partner) => [partner.id, [...(ownOf.get(partner.id) ?? []), ...partner.user_ids.flatMap((id) => accountOf.get(id) ?? [])]]));
  return (id) => all.get(id ?? '') ?? [];
}

const leadKeys = (profile: StrategicProfile): string[] => {
  const { phones, emails, instagram } = identityOf(profile);
  return [...phoneKeys(phones), ...emailKeys(emails), ...(instagram ? [`instagram:${instagram}`] : [])];
};

/** Every key each record can be recognised by, in the order given. */
export async function identityKeys(type: string, profiles: readonly StrategicProfile[]): Promise<Array<ReadonlySet<string>>> {
  const partners = profiles.map((profile) => profile.partner).filter((partner) => partner !== null);
  const ofPartner = isStrategicType(type) ? await partnerKeys(type, partners) : noKeys;
  return profiles.map((profile) => new Set([...leadKeys(profile), ...ofPartner(profile.partner?.id)]));
}

export interface Identified {
  id: string;
  partner_id: string | null;
  keys: ReadonlySet<string>;
  point: GeoPoint;
  precision: LocationPrecision;
}

/** Two exact points further apart than this are two addresses. */
const BRANCH_KM = 0.25;
const isBranch = (one: Identified, two: Identified) => one.precision === 'EXACT' && two.precision === 'EXACT' && distanceKm(one.point, two.point) > BRANCH_KM;

/** One phone or email is one business. One Instagram account at two addresses is two branches of a brand. */
function sameBusiness(one: Identified, two: Identified): boolean {
  const shared = [...one.keys].filter((key) => two.keys.has(key));
  return shared.some((key) => !key.startsWith('instagram:')) || (shared.length > 0 && !isBranch(one, two));
}

/** The onboarded partner speaks for a business; between equals the older record does. */
const speaksFirst = (one: Identified, two: Identified) => Number(one.partner_id === null) - Number(two.partner_id === null) || one.id.localeCompare(two.id);

/** Records of one type with every business once: the one kept, and the others it stands for. */
export function withoutDuplicates<T extends Identified>(records: readonly T[]): Array<{ kept: T; same: T[] }> {
  const groups: Array<{ kept: T; same: T[] }> = [];
  for (const record of [...records].sort(speaksFirst)) {
    const group = groups.find(({ kept, same }) => [kept, ...same].some((member) => sameBusiness(member, record)));
    if (group) group.same.push(record);
    else groups.push({ kept: record, same: [] });
  }
  return groups;
}

/** The one CRM lead of its own kind that shares this partner's phone or email, if it is nobody else's. */
async function leadOfPartner(type: StrategicType, profile: StrategicProfile): Promise<string | null> {
  const keys = [...(await identityKeys(type, [profile]))[0]];
  const valuesOf = (prefix: string) => keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
  const contacts = [...valuesOf('phone:').map((mobile_number) => ({ mobile_number })), ...valuesOf('email:').map((email) => ({ email }))];
  const kind = RECORD_LEAD_TYPE[type];
  const found = new Set((await findLeadDuplicates({ contacts })).filter((row) => row.entity_type === kind).map((row) => row.lead_id));
  const [id] = found;
  const lead = found.size === 1 ? await loadLead(kind, id) : null;
  const owner = (lead?.onboarded_partner as { partner_id?: string } | null | undefined)?.partner_id;
  return lead && (!owner || owner === profile.entity.partner_id) ? id : null;
}

/** The one onboarded partner that shares this lead's phone or email and has no lead yet. */
async function partnerOfLead(type: StrategicType, profile: StrategicProfile): Promise<string | null> {
  const own = new Set(leadKeys(profile).filter((key) => !key.startsWith('instagram:')));
  if (own.size === 0) return null;
  await syncPartners(type);
  const rows = await StrategicEntityModel.find({ entity_type: type, partner_id: { $type: 'string' }, lead_id: null, onboarding_status: { $ne: 'NOT_ONBOARDED' } }).lean<StrategicEntityDoc[]>();
  const partners = (await loadProfiles(rows)).map((row) => row.partner).filter((partner) => partner !== null);
  const keysOf = await partnerKeys(type, partners);
  const same = partners.filter((partner) => keysOf(partner.id).some((key) => own.has(key)));
  return same.length === 1 ? same[0].id : null;
}

/** The record with both of its sides: the onboarded partner and the CRM lead it came from. */
export async function wholeRecord(entity: StrategicEntityDoc): Promise<StrategicEntityDoc> {
  const type = entity.entity_type;
  if (!isStrategicType(type) || (entity.partner_id && entity.lead_id)) return entity;
  const profile = await loadProfile(entity);
  if (entity.partner_id) {
    const leadId = await leadOfPartner(type, profile);
    return leadId ? linkLead(type, entity.partner_id, leadId) : entity;
  }
  const partnerId = entity.lead_id ? await partnerOfLead(type, profile) : null;
  return partnerId ? linkLead(type, partnerId, String(entity.lead_id)) : entity;
}
