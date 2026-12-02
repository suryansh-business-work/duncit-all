import { z } from 'zod';
import type { OpenWaEventFilter } from '@duncit/gql-types';
import { optionalDate, optionalText, orUndefined, untilAfterSince, untilIssue } from '../filters';
import { isoOf, type Translate } from '../shared';

/** The account picker's "every account" entry. */
export const ANY = '*';

export function makeEventsFilterSchema(t: Translate) {
  return z
    .object({
      event: optionalText(t),
      account_id: z.string(),
      chat_id: optionalText(t),
      message_id: optionalText(t),
      since: optionalDate(t),
      until: optionalDate(t),
    })
    .refine(untilAfterSince, untilIssue(t));
}

export type EventsFilterValues = z.output<ReturnType<typeof makeEventsFilterSchema>>;

export const EVENTS_FILTER_DEFAULTS: EventsFilterValues = { event: '', account_id: ANY, chat_id: '', message_id: '', since: null, until: null };

/** What `openwaEvents` is filtered by: an empty box means any. */
export const toEventFilter = (values: EventsFilterValues): OpenWaEventFilter => ({
  event: orUndefined(values.event),
  account_id: values.account_id === ANY ? undefined : values.account_id,
  chat_id: orUndefined(values.chat_id),
  message_id: orUndefined(values.message_id),
  since: isoOf(values.since),
  until: isoOf(values.until),
});
