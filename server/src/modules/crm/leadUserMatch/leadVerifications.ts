import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { verificationService } from '@modules/access/verification/verification.service';
import { VERIFICATION_TYPES } from '@modules/access/verification/verification.model';
import { matchedUserForLead, type LeadContact } from './leadUserMatch';

const isLeadType = (value: string): value is CrmLeadEntityType => (CRM_LEAD_ENTITY_TYPES as readonly string[]).includes(value);

/**
 * A CRM lead's Verification tab: the verifications of the Duncit account the
 * lead's contact details match (the same account `matched_user` shows).
 *
 * The scope is the point: CRM staff see the verifications of the person behind
 * a lead they can open, never any user by id. Numbers stay masked to the last
 * four, as the person sees them; the unmasked review is the admin's.
 */
export async function crmLeadVerifications(entityType: string, leadId: string) {
  if (!isLeadType(entityType)) {
    throw new GraphQLError('Unknown lead type', { extensions: { code: 'BAD_USER_INPUT', field: 'entity_type' } });
  }
  if (!Types.ObjectId.isValid(leadId)) {
    throw new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } });
  }
  const lead = await LEAD_MODELS[entityType].collection.findOne(
    { _id: new Types.ObjectId(leadId) },
    { projection: { contacts: 1 } }
  );
  if (!lead) throw new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } });
  const matched = await matchedUserForLead({}, { contacts: Array.isArray(lead.contacts) ? (lead.contacts as LeadContact[]) : [] });
  if (!matched) return { user_id: null, full_name: null, verifications: [] };
  return {
    user_id: matched.user_id,
    full_name: matched.full_name,
    verifications: await verificationService.listForUser(matched.user_id, VERIFICATION_TYPES),
  };
}
