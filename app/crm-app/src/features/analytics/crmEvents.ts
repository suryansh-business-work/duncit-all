import { CLICKSTREAM_EVENTS, type ClickstreamMicro } from '@duncit/user-core';

import { trackProductEvent } from '@/services/product-analytics';

/**
 * The CRM's business events for usage analytics, sent where the action
 * happens. Each names the lead by its kind and id (entity_type / entity_id)
 * and says what happened — never what was written: no note, email or message
 * text, no contact's name or number, no call content.
 */

type Kind = string;

const lead = (kind: Kind | null | undefined, id: string | null | undefined): ClickstreamMicro => ({
  ...(kind ? { entity_type: kind } : {}),
  ...(id ? { entity_id: id } : {}),
});

/** A lead form's values; only lead_status and assigned_to are read. */
type LeadSnapshot = Readonly<Record<string, unknown>>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function trackLeadViewed(kind: Kind, id: string): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmLeadViewed, { micro: lead(kind, id) });
}

/**
 * A lead was saved: created, or updated with a new status or assignee. The
 * status is the configured stage name (a CRM setting, not a person's words);
 * who it was assigned to is never sent.
 */
export function trackLeadSaved(
  kind: Kind,
  id: string,
  created: boolean,
  before: LeadSnapshot | null,
  after: LeadSnapshot,
): void {
  const micro = lead(kind, id);
  const status = text(after.lead_status);
  const assignee = text(after.assigned_to);
  if (created)
    trackProductEvent(CLICKSTREAM_EVENTS.crmLeadCreated, { micro, properties: { status } });
  else if (before && text(before.lead_status) !== status) {
    trackProductEvent(CLICKSTREAM_EVENTS.crmLeadStatusChanged, {
      micro,
      properties: { from: text(before.lead_status), to: status },
    });
  }
  const assigneeChanged = created
    ? assignee !== ''
    : Boolean(before) && text(before?.assigned_to) !== assignee;
  if (assigneeChanged) {
    trackProductEvent(CLICKSTREAM_EVENTS.crmLeadAssigned, {
      micro,
      properties: { unassigned: assignee === '' },
    });
  }
}

/** Leads moved to another lead type (CRM › Move leads): the CRM's conversion of a lead into another kind. */
export function trackLeadsConverted(from: Kind, to: Kind, moved: number): void {
  if (moved <= 0) return;
  trackProductEvent(CLICKSTREAM_EVENTS.crmLeadConverted, {
    micro: { entity_type: from },
    properties: { to, count: moved },
  });
}

/** A call with a lead was logged: from the phone's call log, or by hand. */
export function trackCallLogged(
  kind: Kind | null,
  id: string | null,
  source: 'device' | 'manual',
  outcome?: string,
): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmCallLogged, {
    micro: lead(kind, id),
    properties: { source, ...(outcome ? { outcome } : {}) },
  });
}

/** A message to a lead (an email, a note, a manual log) was logged — its channel only. */
export function trackMessageLogged(
  kind: Kind,
  id: string,
  channel: 'email' | 'note' | 'manual_log',
): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmMessageLogged, {
    micro: lead(kind, id),
    properties: { channel },
  });
}

/** A reminder was ticked off. */
export function trackTaskCompleted(kind: Kind | null, id: string | null): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmTaskCompleted, { micro: lead(kind, id) });
}

/** A follow-up was scheduled (a reminder, for a lead or general). */
export function trackFollowupScheduled(
  kind: Kind | null,
  id: string | null,
  source: 'reminder' | 'ask_ai',
): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmFollowupScheduled, {
    micro: lead(kind, id),
    properties: { source },
  });
}

/** A lead's quality score was opened (its Quality tab or the list's quick view). */
export function trackQualityScoreViewed(kind: Kind, id: string, where: 'tab' | 'quick_view'): void {
  trackProductEvent(CLICKSTREAM_EVENTS.crmQualityScoreViewed, {
    micro: lead(kind, id),
    properties: { where },
  });
}
