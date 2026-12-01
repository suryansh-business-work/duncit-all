import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { foundOf } from '../contactMap/contactMap.people';
import { isWaivable, personKey } from './campaignByHand';
import { planAudience, type CheckInput } from './campaignCheck';
import { isLeadAddress, maskedAddress } from './campaignService';
import { isAppChannel, type CampaignPersonType, type SkipReason } from './campaign.types';
import type { Planned, Skipped } from './reach/reach.types';

/** The audience check, person by person: whom a campaign reaches, and whom it leaves out and why. */

export type AudiencePart = 'REACHED' | 'LEFT_OUT';

/** A type and not an interface: the table reads its rows by field name. */
export type AudiencePersonRow = {
  id: string;
  key: string;
  person_type: CampaignPersonType;
  name: string;
  address: string;
  reason: SkipReason | null;
  forced: boolean;
  can_force: boolean;
};

/** Sorting, searching and filtering the people of an audience. */
export const AUDIENCE_PEOPLE_TABLE: TableEntityConfig = {
  searchFields: ['name', 'address'],
  sortFields: { name: 'name', address: 'address', person_type: 'person_type', reason: 'reason' },
  filterFields: {
    name: { type: 'string' },
    person_type: { type: 'enum' },
    reason: { type: 'enum' },
    forced: { type: 'boolean' },
  },
  defaultSort: { name: 1 },
};

/** The same for a seat that does not see a lead's address: it cannot be looked up or ordered by one either. */
const MASKED_TABLE: TableEntityConfig = {
  ...AUDIENCE_PEOPLE_TABLE,
  searchFields: ['name'],
  sortFields: { name: 'name', person_type: 'person_type', reason: 'reason' },
};

const isSkipped = (planned: Planned): planned is Skipped => 'reason' in planned;

/** One page of the people a channel reaches in an audience, or leaves out. */
export async function audiencePeople(input: CheckInput, part: AudiencePart, query: TableQueryInput | null | undefined, hide: boolean) {
  const { plan, byHand } = await planAudience(input);
  // An app campaign reaches an account, which has no address to show.
  const addressed = !isAppChannel(input.channel);
  const planned: readonly Planned[] = part === 'REACHED' ? plan.send : plan.skip;
  const rows = planned.map((one, index): AudiencePersonRow => {
    const { person, name } = one;
    const key = personKey(person);
    const reason = isSkipped(one) ? one.reason : null;
    const address = addressed ? one.address : '';
    return {
      id: `${index}:${key}`,
      key,
      person_type: person.type,
      name,
      address: hide && isLeadAddress(person.type, foundOf(one)?.source) ? maskedAddress(address) : address,
      reason,
      forced: byHand.isForced(person),
      can_force: reason !== null && key !== '' && isWaivable(reason),
    };
  });
  return applyTableQueryInMemory(rows, query, hide ? MASKED_TABLE : AUDIENCE_PEOPLE_TABLE);
}
