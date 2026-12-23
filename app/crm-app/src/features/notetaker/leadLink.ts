import type { NotetakerScheduleLink } from '@duncit/forms/schemas';

import { isLeadKind, type LeadKind } from '@/features/leads/leadKinds';
import type { NotetakerLinkKind } from '@/generated/graphql/graphql';

/** The lead a meeting is about, when the note taker is sent from a lead's Meetings tab. */
export interface MeetingLead {
  kind: LeadKind;
  id: string;
  /** The lead's name, shown on the schedule screen. */
  label: string;
}

/** The schedule's link for a lead: kind CRM_LEAD, its CrmEntityType and id; none without one. */
export const scheduleLinkOf = (
  lead: MeetingLead | null | undefined,
): NotetakerScheduleLink | null =>
  lead ? { kind: 'CRM_LEAD', entity_type: lead.kind, entity_id: lead.id } : null;

/** The lead a meeting's link points at, to open it; null when it is not a CRM lead this app knows. */
export function leadOfLink(
  link: { kind: NotetakerLinkKind; entity_type: string; entity_id: string } | null | undefined,
): { kind: LeadKind; id: string } | null {
  if (link?.kind !== 'CRM_LEAD' || !isLeadKind(link.entity_type)) return null;
  return { kind: link.entity_type, id: link.entity_id };
}
