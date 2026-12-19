import { entitiesByIds } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { contactsOf, distinctContacts, identityOf, loadProfiles, type StrategicContactRow, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import { inSequence } from '@utils/in-sequence';
import type { MatchDoc } from './strategicMap.model';

/** Who to reach for a listed business: the record shown first, then the other CRM leads that are the same one. */

type Listed = Pick<MatchDoc, 'target_id' | 'entity_type' | 'lead_id' | 'also_lead_ids'>;

/** The profiles behind each row, in the order given. */
async function profilesOf(rows: readonly Listed[]): Promise<StrategicProfile[][]> {
  const leadIds = rows.flatMap((row) => [row.lead_id, ...row.also_lead_ids]).filter((id) => id !== null && id !== undefined);
  const [targets, others] = await Promise.all([entitiesByIds(rows.map((row) => row.target_id)), StrategicEntityModel.find({ lead_id: { $in: leadIds } }).lean<StrategicEntityDoc[]>()]);
  const entities = [...new Map([...targets, ...others].map((entity) => [String(entity._id), entity])).values()];
  const profiles = await loadProfiles(entities);
  const byId = new Map(profiles.map((profile) => [String(profile.entity._id), profile]));
  const byLead = new Map(profiles.map((profile) => [`${profile.type}:${profile.entity.lead_id}`, profile]));
  return rows.map((row) => {
    const all = [byId.get(row.target_id), ...[row.lead_id, ...row.also_lead_ids].map((id) => byLead.get(`${row.entity_type}:${id}`))];
    return [...new Set(all.filter((profile) => profile !== undefined))];
  });
}

const contactsAcross = async (profiles: readonly StrategicProfile[]): Promise<StrategicContactRow[]> => distinctContacts((await inSequence(profiles, contactsOf)).flat());

/** The contacts of many rows, in the order given. */
export const contactsOfMatches = async (rows: readonly Listed[]): Promise<StrategicContactRow[][]> => inSequence(await profilesOf(rows), contactsAcross);

/** One listed record's contacts with its website and Instagram. */
export async function contactOfMatch(row: Listed) {
  const [profiles] = await profilesOf([row]);
  const identities = profiles.map(identityOf);
  const instagram = identities.map((identity) => identity.instagram).find(Boolean);
  return {
    contacts: await contactsAcross(profiles),
    website: identities.map((identity) => identity.website).find(Boolean) ?? '',
    instagram_url: instagram ? `https://www.instagram.com/${instagram}/` : '',
  };
}
