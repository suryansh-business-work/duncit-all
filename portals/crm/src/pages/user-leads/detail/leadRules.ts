import { WA_LEAD_STAGES, type WaLeadEditValues } from '@duncit/forms/schemas';
import type { LeadDetail } from '../waLeads.gql';

const at = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : 0);

/** True while a person who asked not to be messaged has not written again since. Only their own message lifts it. */
export const isOptedOut = (lead: Pick<LeadDetail, 'opted_out_at' | 'last_received_at'>): boolean =>
  !!lead.opted_out_at && at(lead.last_received_at) <= at(lead.opted_out_at);

/** The lead as the edit form shows it. */
export const toEditValues = (lead: LeadDetail): WaLeadEditValues => ({
  name: lead.name,
  city: lead.city ?? '',
  area: lead.area ?? '',
  state: lead.state ?? '',
  user_type: lead.user_type ?? '',
  language: lead.language ?? '',
  stage: WA_LEAD_STAGES.find((stage) => stage === lead.stage) ?? 'NEW',
  tags: [...lead.tags],
  list_ids: [...lead.list_ids],
  notes: lead.notes ?? '',
  do_not_campaign: lead.do_not_campaign,
  do_not_campaign_reason: lead.do_not_campaign_reason ?? '',
});

/**
 * What one save sends. The campaign flag goes only when it changed, because saving it records who set
 * it and when; lists go only when they could be read, so a failed read never empties them.
 */
export function toEditInput(values: WaLeadEditValues, lead: LeadDetail, knownLists: readonly string[] | null) {
  const { do_not_campaign, do_not_campaign_reason, list_ids, ...rest } = values;
  const flagChanged =
    do_not_campaign !== lead.do_not_campaign || (do_not_campaign && do_not_campaign_reason !== (lead.do_not_campaign_reason ?? ''));
  return {
    ...rest,
    ...(knownLists ? { list_ids: list_ids.filter((id) => knownLists.includes(id)) } : {}),
    ...(flagChanged ? { do_not_campaign, do_not_campaign_reason } : {}),
  };
}
