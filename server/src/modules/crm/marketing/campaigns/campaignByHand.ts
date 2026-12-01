import type { CampaignPerson } from './campaignPeople';
import { CAMPAIGN_PERSON_TYPES, type SkipReason } from './campaign.types';

/**
 * The people somebody took out of a campaign's audience, or put back into it,
 * one by one. Each is named by a key that holds no address: a lead's contact is
 * not for every seat that may pick who a campaign goes to.
 */

/** Who a person is, whatever else changes about them. '' for somebody who cannot be named: a typed-in number that is not one. */
export function personKey({ type, id, whatsapp }: Pick<CampaignPerson, 'type' | 'id' | 'whatsapp'>): string {
  if (id) return `${type}:${id.toHexString()}`;
  return whatsapp ? `${type}:${whatsapp}` : '';
}

const TYPES: ReadonlySet<string> = new Set(CAMPAIGN_PERSON_TYPES);
const WHO = /^(?:[\da-f]{24}|\d{6,15})$/;

/** Whether something is a key personKey gives. */
export function isPersonKey(key: string): boolean {
  const [type, who = '', ...rest] = key.split(':');
  return rest.length === 0 && TYPES.has(type) && WHO.test(who);
}

/** What a campaign keeps of it; one saved before this was there keeps nothing. */
export interface HandPicked {
  removed_people?: readonly string[] | null;
  forced_people?: readonly string[] | null;
}

export interface ByHand {
  isRemoved(person: CampaignPerson): boolean;
  isForced(person: CampaignPerson): boolean;
}

/** Whether somebody is one of these. Asked of everybody in an audience, so nothing is worked out when nobody was picked. */
function isOneOf(keys: readonly string[] | null | undefined): (person: CampaignPerson) => boolean {
  const picked = new Set(keys);
  picked.delete('');
  return (person) => picked.size > 0 && picked.has(personKey(person));
}

export const byHandOf = ({ removed_people, forced_people }: HandPicked): ByHand => ({ isRemoved: isOneOf(removed_people), isForced: isOneOf(forced_people) });

/** Nobody was taken out or put back. */
export const NOBODY_BY_HAND: ByHand = byHandOf({});

/**
 * The reasons somebody may be put back over. The others stand whoever says so:
 * the person asked not to be written to, has nothing to be written to on, would
 * get an empty variable, or somebody else gets it on the same address.
 */
const WAIVABLE = ['EXCLUDED', 'INVALID_EMAIL', 'NOT_ON_WHATSAPP', 'NO_NAME', 'WEEKLY_CAP', 'RECENTLY_MESSAGED', 'NO_DEVICE'] as const satisfies readonly SkipReason[];
const WAIVED: ReadonlySet<SkipReason> = new Set(WAIVABLE);

export const isWaivable = (reason: SkipReason): boolean => WAIVED.has(reason);

/** The first of these that still leaves somebody out, in the order they are asked; null when none does. */
export const standing = (reasons: readonly (SkipReason | false | null | undefined)[], forced: boolean): SkipReason | null =>
  reasons.find((reason): reason is SkipReason => Boolean(reason) && !(forced && isWaivable(reason as SkipReason))) ?? null;
