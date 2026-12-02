import { z } from 'zod';
import type { ClickstreamRuleInput } from '@duncit/gql-types';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { numberOrBlank } from '../../common/zod';
import type { ClickstreamRule } from '../queries';

export const RULE_SCOPES = ['GLOBAL', 'PLATFORM', 'APP_VERSION', 'SEGMENT', 'USER', 'SCREEN', 'COMPONENT', 'EVENT'] as const;
export type RuleScope = (typeof RULE_SCOPES)[number];

/** Each scope's words and what its match field holds. Written out for the localization gate. */
export const SCOPE_LABEL: Record<RuleScope, string> = {
  GLOBAL: 'analytics.clickstream.rules.scopeGlobal',
  PLATFORM: 'analytics.clickstream.rules.scopePlatform',
  APP_VERSION: 'analytics.clickstream.rules.scopeVersion',
  SEGMENT: 'analytics.clickstream.rules.scopeSegment',
  USER: 'analytics.clickstream.rules.scopeUser',
  SCREEN: 'analytics.clickstream.rules.scopeScreen',
  COMPONENT: 'analytics.clickstream.rules.scopeComponent',
  EVENT: 'analytics.clickstream.rules.scopeEvent',
};

export const MATCH_HINT: Record<RuleScope, string> = {
  GLOBAL: 'analytics.clickstream.rules.matchGlobal',
  PLATFORM: 'analytics.clickstream.rules.matchPlatform',
  APP_VERSION: 'analytics.clickstream.rules.matchVersion',
  SEGMENT: 'analytics.clickstream.rules.matchSegment',
  USER: 'analytics.clickstream.rules.matchUser',
  SCREEN: 'analytics.clickstream.rules.matchScreen',
  COMPONENT: 'analytics.clickstream.rules.matchComponent',
  EVENT: 'analytics.clickstream.rules.matchEvent',
};

/** A rule that turns capture on for one person must end within this many days (the server holds the same line). */
export const MAX_PERSON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const MATCH_MAX = 160;

export interface RuleMessages {
  matchRequired: string;
  globalMatch: string;
  overlap: string;
  nothingSet: string;
  rateRange: string;
  windowOrder: string;
  personEnd: string;
  reasonRequired: string;
  reasonTooLong: string;
}

export const ruleSchema = (messages: RuleMessages, now: () => Date = () => new Date()) =>
  z
    .object({
      id: z.string().optional(),
      scope: z.enum(RULE_SCOPES),
      match: z.string().trim().min(1, messages.matchRequired).max(MATCH_MAX, messages.matchRequired),
      platform: z.string(),
      turn_on: z.array(z.string()),
      turn_off: z.array(z.string()),
      sample_rate: numberOrBlank(),
      enabled: z.boolean(),
      starts_at: z.date().nullable(),
      expires_at: z.date().nullable(),
      reason: z.string().trim().min(MIN_REASON, messages.reasonRequired).max(MAX_REASON, messages.reasonTooLong),
    })
    .superRefine((values, ctx) => {
      const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (values.scope === 'GLOBAL' && values.match.trim() !== '*') fail('match', messages.globalMatch);
      if (values.turn_on.some((key) => values.turn_off.includes(key))) fail('turn_off', messages.overlap);
      const hasRate = !Number.isNaN(values.sample_rate);
      if (hasRate && (values.sample_rate < 0 || values.sample_rate > 1)) fail('sample_rate', messages.rateRange);
      if (values.turn_on.length === 0 && values.turn_off.length === 0 && !hasRate) fail('turn_on', messages.nothingSet);
      if (values.starts_at && values.expires_at && values.starts_at >= values.expires_at) fail('expires_at', messages.windowOrder);
      if (values.scope === 'USER' && values.turn_on.length > 0) {
        const limit = now().getTime() + MAX_PERSON_DAYS * DAY_MS;
        if (!values.expires_at || values.expires_at.getTime() > limit) fail('expires_at', messages.personEnd);
      }
    });

export type RuleValues = z.infer<ReturnType<typeof ruleSchema>>;

export const emptyRule = (scope: RuleScope = 'PLATFORM'): RuleValues => ({
  scope,
  match: scope === 'GLOBAL' ? '*' : '',
  platform: '',
  turn_on: [],
  turn_off: [],
  sample_rate: Number.NaN,
  enabled: true,
  starts_at: null,
  expires_at: null,
  reason: '',
});

const toDate = (value: string | null | undefined) => (value ? new Date(value) : null);

/** A saved rule back into the form, ready to edit. */
export function toRuleValues(rule: ClickstreamRule): RuleValues {
  return {
    id: rule.id,
    scope: (RULE_SCOPES as readonly string[]).includes(rule.scope) ? (rule.scope as RuleScope) : 'GLOBAL',
    match: rule.match,
    platform: rule.platform,
    turn_on: rule.features.filter((one) => one.enabled).map((one) => one.key),
    turn_off: rule.features.filter((one) => !one.enabled).map((one) => one.key),
    sample_rate: rule.sample_rate ?? Number.NaN,
    enabled: rule.enabled,
    starts_at: toDate(rule.starts_at),
    expires_at: toDate(rule.expires_at),
    reason: '',
  };
}

export function toRuleInput(values: RuleValues): ClickstreamRuleInput {
  return {
    id: values.id,
    scope: values.scope,
    match: values.match.trim(),
    platform: values.platform || null,
    switches: [...values.turn_on.map((key) => ({ key, enabled: true })), ...values.turn_off.map((key) => ({ key, enabled: false }))],
    sample_rate: Number.isNaN(values.sample_rate) ? null : values.sample_rate,
    enabled: values.enabled,
    starts_at: values.starts_at?.toISOString() ?? null,
    expires_at: values.expires_at?.toISOString() ?? null,
    reason: values.reason.trim(),
  };
}
