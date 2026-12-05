import type { DeliveryEvent } from './delivery.fields';
import type { DeliveryState } from './delivery.lifecycle';

/**
 * A message's life as a list, oldest first: when it was created and handed
 * over, then every receipt — from the events a row keeps, and from its stamps
 * for rows written before events existed (source RECORD). One entry per state.
 */

export interface TimelineEntry {
  state: DeliveryState;
  at: Date;
  /** WEBHOOK, RECONCILE, REPLAY, SUBMIT, RETRY, or RECORD for a stamp with no event behind it. */
  source: string;
  detail: string;
}

export interface TimelineInput {
  created_at: Date;
  /** When AiSensy accepted it; null when it never did. */
  submitted_at: Date | null;
  /** AiSensy's refusal at the handover, when it refused. */
  rejected_reason: string;
  stamps: Partial<Record<DeliveryState, Date | null>>;
  events: readonly DeliveryEvent[];
}

export function timelineOf(input: TimelineInput): TimelineEntry[] {
  const entries = new Map<DeliveryState, TimelineEntry>();
  entries.set('CREATED', {
    state: 'CREATED',
    at: input.created_at,
    source: 'RECORD',
    detail: '',
  });
  if (input.submitted_at)
    entries.set('SUBMITTED', {
      state: 'SUBMITTED',
      at: input.submitted_at,
      source: 'SUBMIT',
      detail: '',
    });
  else if (input.rejected_reason)
    entries.set('REJECTED', {
      state: 'REJECTED',
      at: input.created_at,
      source: 'SUBMIT',
      detail: input.rejected_reason,
    });
  for (const event of input.events) {
    if (!entries.has(event.state))
      entries.set(event.state, {
        state: event.state,
        at: event.at,
        source: event.source,
        detail: event.detail,
      });
  }
  for (const [state, at] of Object.entries(input.stamps) as [DeliveryState, Date | null][]) {
    if (at && !entries.has(state)) entries.set(state, { state, at, source: 'RECORD', detail: '' });
  }
  return [...entries.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}
