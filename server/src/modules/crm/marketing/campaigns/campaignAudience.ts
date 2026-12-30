import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { AudienceListModel, type IAudienceList } from '../audienceList.model';
import { isPersonKey, type HandPicked } from './campaignByHand';
import { bad } from './campaign.input';
import { CAMPAIGN_LIMITS } from './campaign.limits';
import { CAMPAIGN_AUDIENCE_KINDS, type CampaignAudienceKind } from './campaign.types';
import type { AudienceSnapshot } from './campaignCommon';

/** The lists one campaign may leave out. */

export interface AudienceInput {
  kind: CampaignAudienceKind;
  list_id?: string | null;
  exclude_list_ids?: (string | null)[] | null;
  removed?: (string | null)[] | null;
  forced?: (string | null)[] | null;
}

export interface CleanAudience {
  kind: CampaignAudienceKind;
  list_id: string | null;
  exclude_list_ids: string[];
  /** People taken out by hand, and put back, by key. */
  removed: string[];
  forced: string[];
}

/** The keys somebody picked by hand, each once. */
function cleanKeys(field: 'removed' | 'forced', keys: AudienceInput['removed']): string[] {
  const clean = [...new Set((keys ?? []).map(String))];
  if (!clean.every(isPersonKey)) throw bad('One of the people picked by hand is not a person of this audience', field);
  if (clean.length > CAMPAIGN_LIMITS.byHand) throw bad(`Pick at most ${CAMPAIGN_LIMITS.byHand} people by hand. To leave out more, use a list.`, field);
  return clean;
}

/** The people picked by hand, as a campaign keeps them. */
export const handPickedOf = ({ removed, forced }: Pick<CleanAudience, 'removed' | 'forced'>) => ({ removed_people: removed, forced_people: forced });

/** And as a stored campaign answers them. */
export const keptByHand = ({ removed_people, forced_people }: HandPicked) => ({ removed: [...(removed_people ?? [])], forced: [...(forced_people ?? [])] });

/** An audience a channel can use, or why it is not one. */
export function cleanAudience(input: AudienceInput | null | undefined, allowed: readonly CampaignAudienceKind[]): CleanAudience {
  const kind = CAMPAIGN_AUDIENCE_KINDS.find((one) => one === input?.kind);
  if (!kind || !allowed.includes(kind)) throw bad('Pick who this campaign goes to', 'audience');
  const list_id = kind === 'LIST' ? (input?.list_id ?? '') : null;
  if (list_id !== null && !Types.ObjectId.isValid(list_id)) throw bad('Pick the audience list to send to', 'audience');
  const excluded = [...new Set((input?.exclude_list_ids ?? []).map(String))].filter((id) => id !== list_id);
  if (excluded.some((id) => !Types.ObjectId.isValid(id))) throw bad('One of the lists to leave out is not a list', 'exclude_list_ids');
  if (excluded.length > CAMPAIGN_LIMITS.excludedLists) throw bad(`Leave out at most ${CAMPAIGN_LIMITS.excludedLists} lists`, 'exclude_list_ids');
  const removed = cleanKeys('removed', input?.removed);
  // Taken out wins: nobody is written to whom somebody took out.
  const forced = cleanKeys('forced', input?.forced).filter((key) => !removed.includes(key));
  return { kind, list_id, exclude_list_ids: excluded, removed, forced };
}

const ruleOf = ({ field, op, value, values }: { field: string; op: string; value?: string | null; values?: string[] | null }) => ({ field, op, value: value ?? null, values: values ?? [] });

const EVERYONE: AudienceSnapshot = {
  list_id: null,
  name: '',
  kind: null,
  mode: null,
  lead_types: [],
  search: '',
  filters: [],
  crm_match: 'ALL',
  crm_groups: [],
  excluded: [],
};

const ofList = (doc: IAudienceList): AudienceSnapshot => ({
  list_id: String(doc._id),
  name: doc.name,
  kind: doc.kind ?? 'IN_APP',
  mode: doc.mode ?? 'LIVE',
  lead_types: [...(doc.lead_types ?? [])],
  search: doc.search ?? '',
  filters: (doc.filters ?? []).map(ruleOf),
  crm_match: doc.crm_match ?? 'ALL',
  crm_groups: (doc.crm_groups ?? []).map((group) => ({ match: group.match, rules: group.rules.map(ruleOf) })),
  excluded: [],
});

/** A list is on hold while its name says "Do Not Send", however that is spaced or cased. */
export const isOnHold = (name: string): boolean => name.toLowerCase().split(/[^a-z]+/).join(' ').includes('do not send');

const assertNotOnHold = (name: string): void => {
  if (isOnHold(name)) throw bad(`"${name}" says Do Not Send, so no campaign can go to it. Rename the list once these people have agreed to hear from you.`, 'audience');
};

/** Refuse a list on hold. Asked wherever a list turns into people to write to, so a renamed one stops the runs already booked too. */
export async function assertListSendable(listId: unknown): Promise<void> {
  const list = Types.ObjectId.isValid(String(listId)) ? await AudienceListModel.findById(listId).select('name').lean<Pick<IAudienceList, 'name'>>() : null;
  if (list) assertNotOnHold(list.name);
}

/** An audience as it is now, kept with a campaign: the list may change or go, and the campaign still says who it was for. */
export async function audienceSnapshot(audience: Pick<CleanAudience, 'list_id' | 'exclude_list_ids'>): Promise<AudienceSnapshot> {
  const ids = [...(audience.list_id ? [audience.list_id] : []), ...audience.exclude_list_ids];
  const docs = ids.length > 0 ? await AudienceListModel.find({ _id: { $in: ids } }).lean<IAudienceList[]>() : [];
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  const list = audience.list_id ? byId.get(audience.list_id) : undefined;
  if (audience.list_id && !list) throw new GraphQLError('Audience list not found', { extensions: { code: 'NOT_FOUND' } });
  if (list) assertNotOnHold(list.name);
  const excluded = audience.exclude_list_ids.flatMap((id) => {
    const doc = byId.get(id);
    return doc ? [{ list_id: id, name: doc.name }] : [];
  });
  return { ...(list ? ofList(list) : EVERYONE), excluded };
}

/** Whether any of the lists a campaign names holds CRM leads — who may work with it depends on that. */
export async function drawsOnLeads(listIds: readonly (string | null | undefined)[]): Promise<boolean> {
  const ids = listIds.filter((id): id is string => Boolean(id) && Types.ObjectId.isValid(id as string));
  if (ids.length === 0) return false;
  return Boolean(await AudienceListModel.exists({ _id: { $in: ids }, kind: 'CRM' }));
}
