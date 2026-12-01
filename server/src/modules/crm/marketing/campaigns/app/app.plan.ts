import { Types } from 'mongoose';
import type { CleanAudience } from '../campaignAudience';
import { exclusionOf, peopleOf } from '../campaignPeople';
import { appPlan, type AppReach } from '../reach/app.reach';
import type { Planned } from '../reach/reach.types';
import type { AppAudience, AppCampaignDoc } from './appCampaign.model';

/** Who an app campaign is for, and the row each of them gets. */

type AimedAt = Pick<AppCampaignDoc, 'audience' | 'audience_list_id' | 'exclude_list_ids'>;

/** The stored audience as the campaign screens name it. */
export const audienceOf = (doc: AimedAt): CleanAudience => ({
  kind: doc.audience === 'ALL_USERS' ? 'ALL_USERS' : 'LIST',
  list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  exclude_list_ids: doc.exclude_list_ids.map(String),
});

export const storedAudience = (audience: CleanAudience): AppAudience => (audience.kind === 'ALL_USERS' ? 'ALL_USERS' : 'AUDIENCE_LIST');

/** Who a campaign reaches right now, and who it does not. */
export async function planApp(doc: AimedAt & Pick<AppCampaignDoc, 'devices'>): Promise<AppReach> {
  const audience = audienceOf(doc);
  const [people, isExcluded] = await Promise.all([peopleOf(audience), exclusionOf(audience.exclude_list_ids)]);
  return appPlan(people, { isExcluded, devices: doc.devices });
}

/** One person's row. Whoever has no account has no address either. */
export const rowOf = (doc: Pick<AppCampaignDoc, 'channel'>, { person, address, name }: Planned) => ({
  channel: doc.channel,
  person_type: person.type,
  person_id: person.id,
  user_id: address ? new Types.ObjectId(address) : null,
  name,
});
