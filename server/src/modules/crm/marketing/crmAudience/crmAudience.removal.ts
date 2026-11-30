import { Types } from 'mongoose';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import type { TableQueryInput } from '@utils/table-query';
import { AudienceListModel } from '../audienceList.model';
import { audienceMemberService } from '../audienceMember.service';
import { audienceRefs, audienceSelectionRefs, type CompiledAudience } from './crmAudience.query';
import { compiledList, type LeadRef } from './crmAudience.service';
import { AUDIENCE_LEAD_TYPES, allOf, type AudienceLeadType, type Filter } from './crmAudience.types';

/**
 * Taking leads out of a saved CRM audience. The leads themselves stay in the CRM: the list just
 * stops holding them, so a LIVE list does not match them back in and a campaign to it leaves them out.
 */

export interface MemberSelectionInput {
  members?: { lead_type: AudienceLeadType; id: string }[] | null;
  all_matching?: boolean | null;
  query?: TableQueryInput | null;
  row_from?: number | null;
  row_to?: number | null;
}

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

async function loadCrmList(listId: string) {
  const doc = Types.ObjectId.isValid(listId) ? await AudienceListModel.findById(listId) : null;
  if (!doc) throw new GraphQLError('Audience list not found', { extensions: { code: 'NOT_FOUND' } });
  if (doc.kind !== 'CRM') throw bad('This list does not hold CRM leads');
  if (doc.mode === 'FIXED') throw bad('A fixed list never changes: nobody can be added or removed');
  return doc;
}

/** The ticked leads, as far as the list holds them. */
async function pickedRefs(audience: CompiledAudience, members: NonNullable<MemberSelectionInput['members']>) {
  const picked = new Map<AudienceLeadType, Filter>();
  for (const type of AUDIENCE_LEAD_TYPES) {
    const ids = members.filter((member) => member.lead_type === type && Types.ObjectId.isValid(member.id)).map((member) => new Types.ObjectId(member.id));
    const held = audience.get(type);
    if (held && ids.length > 0) picked.set(type, allOf([held, { _id: { $in: ids } }]));
  }
  return picked.size > 0 ? audienceRefs(picked) : [];
}

/** The leads a selection names: a range of rows or every match of the table's query, or the ticked ones. */
function selectedRefs(audience: CompiledAudience, selection: MemberSelectionInput) {
  if (selection.row_from != null || selection.row_to != null) {
    const from = selection.row_from ?? 0;
    const to = selection.row_to ?? 0;
    if (from < 1 || to < from) throw bad('Give a first row of 1 or more and a last row that is not before it.');
    return audienceSelectionRefs(audience, selection.query, { from, to });
  }
  if (selection.all_matching) return audienceSelectionRefs(audience, selection.query);
  return pickedRefs(audience, selection.members ?? []);
}

/**
 * Remove a selection from a LIVE or GROWING list. `expected` is the number the person confirmed: when
 * the selection no longer holds exactly that many, nothing is removed.
 */
export async function removeAudienceMembers(listId: string, selection: MemberSelectionInput, expected: number, byUserId: string): Promise<number> {
  const list = await loadCrmList(listId);
  const refs = await selectedRefs(await compiledList(list), selection);
  if (refs.length === 0) throw bad('Select at least one lead of this list.');
  if (refs.length !== expected) {
    throw bad(`The selection now holds ${refs.length} leads, not ${expected}. Nothing was removed. Select the leads again.`);
  }
  const members: LeadRef[] = refs.map((ref) => ({ lead_type: ref.lead_type, lead_id: ref._id }));
  await audienceMemberService.remove(list._id, members.map((member) => ({ entity_type: member.lead_type, entity_id: member.lead_id })));
  logs.server.info('crmAudience', 'removeMembers', { list_id: listId, removed: members.length, by: byUserId });
  return members.length;
}
