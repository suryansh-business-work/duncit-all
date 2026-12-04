import { isValid, parseISO } from 'date-fns';
import { z } from 'zod';
import type { ClickstreamDeletionInput } from '@duncit/gql-types';
import { numberOrBlank } from '../../common/zod';

export const CONDITIONS = ['BEFORE', 'AFTER', 'BETWEEN', 'OLDER_THAN', 'ON_DATE', 'SELECTED_RECORDS', 'SELECTED_SESSIONS', 'USER', 'ALL_MATCHING'] as const;
export type DeleteCondition = (typeof CONDITIONS)[number];

/** Each condition's words. Written out for the localization gate. */
export const CONDITION_LABEL: Record<DeleteCondition, string> = {
  BEFORE: 'analytics.clickstream.delete.conditionBefore',
  AFTER: 'analytics.clickstream.delete.conditionAfter',
  BETWEEN: 'analytics.clickstream.delete.conditionBetween',
  OLDER_THAN: 'analytics.clickstream.delete.conditionOlderThan',
  ON_DATE: 'analytics.clickstream.delete.conditionOnDate',
  SELECTED_RECORDS: 'analytics.clickstream.delete.conditionRecords',
  SELECTED_SESSIONS: 'analytics.clickstream.delete.conditionSessions',
  USER: 'analytics.clickstream.delete.conditionUser',
  ALL_MATCHING: 'analytics.clickstream.delete.conditionAll',
};

/** The conditions read with one day. */
export const ONE_DAY: ReadonlySet<DeleteCondition> = new Set<DeleteCondition>(['BEFORE', 'AFTER', 'ON_DATE']);

/** The most days back OLDER_THAN may reach — the longest any data is kept. */
export const MAX_OLDER_THAN_DAYS = 1095;
/** The most ids one deletion names. */
export const MAX_IDS = 1000;

export interface DeleteScopeMessages {
  typesRequired: string;
  dateRequired: string;
  rangeOrder: string;
  daysRange: string;
  idsRequired: string;
  tooManyIds: string;
  userRequired: string;
  timezoneRequired: string;
}

const isDay = (value: string) => value.length === 10 && isValid(parseISO(value));

/** A comma, space or newline separated list, without blanks or repeats. */
export const splitList = (text: string): string[] => [...new Set(text.split(/[\s,]+/).map((one) => one.trim()).filter(Boolean))];

export const deleteScopeSchema = (messages: DeleteScopeMessages) =>
  z
    .object({
      data_types: z.array(z.string()).min(1, messages.typesRequired),
      condition: z.enum(CONDITIONS),
      date: z.string(),
      from: z.string(),
      to: z.string(),
      older_than_days: numberOrBlank(),
      record_ids: z.string(),
      session_ids: z.string(),
      user_id: z.string().trim(),
      timezone: z.string().trim().min(1, messages.timezoneRequired),
      platform: z.string(),
      app_version: z.string().trim(),
      screen_name: z.string().trim(),
      component_id: z.string().trim(),
      event_names: z.string(),
    })
    .superRefine((values, ctx) => {
      const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (ONE_DAY.has(values.condition) && !isDay(values.date)) fail('date', messages.dateRequired);
      if (values.condition === 'BETWEEN') {
        if (!isDay(values.from)) fail('from', messages.dateRequired);
        if (!isDay(values.to)) fail('to', messages.dateRequired);
        if (isDay(values.from) && isDay(values.to) && values.from > values.to) fail('to', messages.rangeOrder);
      }
      if (values.condition === 'OLDER_THAN') {
        const days = values.older_than_days;
        if (!Number.isInteger(days) || days < 1 || days > MAX_OLDER_THAN_DAYS) fail('older_than_days', messages.daysRange);
      }
      const ids = (path: 'record_ids' | 'session_ids') => {
        const list = splitList(values[path]);
        if (list.length === 0) fail(path, messages.idsRequired);
        else if (list.length > MAX_IDS) fail(path, messages.tooManyIds);
      };
      if (values.condition === 'SELECTED_RECORDS') ids('record_ids');
      if (values.condition === 'SELECTED_SESSIONS') ids('session_ids');
      if (values.condition === 'USER' && !values.user_id) fail('user_id', messages.userRequired);
    });

export type DeleteScopeValues = z.infer<ReturnType<typeof deleteScopeSchema>>;

export const emptyDeleteScope = (timezone: string): DeleteScopeValues => ({
  data_types: [],
  condition: 'OLDER_THAN',
  date: '',
  from: '',
  to: '',
  older_than_days: 90,
  record_ids: '',
  session_ids: '',
  user_id: '',
  timezone,
  platform: '',
  app_version: '',
  screen_name: '',
  component_id: '',
  event_names: '',
});

const optional = (value: string) => (value ? value : undefined);

/** The form as the server's deletion input: only what the condition reads, and the filters that are set. */
export function toDeletionInput(values: DeleteScopeValues): ClickstreamDeletionInput {
  const { condition } = values;
  const events = splitList(values.event_names);
  return {
    data_types: values.data_types,
    condition,
    timezone: values.timezone,
    date: ONE_DAY.has(condition) ? values.date : undefined,
    from: condition === 'BETWEEN' ? values.from : undefined,
    to: condition === 'BETWEEN' ? values.to : undefined,
    older_than_days: condition === 'OLDER_THAN' ? values.older_than_days : undefined,
    record_ids: condition === 'SELECTED_RECORDS' ? splitList(values.record_ids) : undefined,
    session_ids: condition === 'SELECTED_SESSIONS' ? splitList(values.session_ids) : undefined,
    user_id: condition === 'USER' ? values.user_id : undefined,
    platform: optional(values.platform),
    app_version: optional(values.app_version),
    screen_name: optional(values.screen_name),
    component_id: optional(values.component_id),
    event_names: events.length > 0 ? events : undefined,
  };
}
