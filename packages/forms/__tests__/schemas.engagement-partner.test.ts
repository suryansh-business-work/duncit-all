/**
 * Engagement console: logging a call with an onboarded partner, and naming the
 * Marketing audience a list of partners is sent to. The limits are the
 * server's (partnerEngagement.actions.ts mirrors them).
 */
import { describe, expect, it } from 'vitest';

import {
  ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX,
  ENGAGEMENT_AUDIENCE_MAX_PARTNERS,
  ENGAGEMENT_AUDIENCE_NAME_MAX,
  ENGAGEMENT_CALL_MINUTES_MAX,
  ENGAGEMENT_CALL_OUTCOMES,
  ENGAGEMENT_INACTIVE_DAYS,
  ENGAGEMENT_NOTE_MAX,
  makeEngagementAudienceSchema,
  makeEngagementCallLogSchema,
  makeEngagementSettingsSchema,
} from '../src/schemas';

/** Hands back the key, so a message failure names the key that was wrong. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${Object.values(options.vars).join("|")}` : key;

const issues = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, values: unknown) => {
  const result = schema.safeParse(values);
  return result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('makeEngagementCallLogSchema', () => {
  const schema = makeEngagementCallLogSchema(t);

  it.each(ENGAGEMENT_CALL_OUTCOMES)('accepts the %s outcome', (outcome) => {
    expect(schema.parse({ outcome, minutes: '0', notes: '' })).toEqual({ outcome, minutes: 0, notes: '' });
  });

  it('trims the notes it keeps and accepts the longest call', () => {
    expect(schema.parse({ outcome: 'CONNECTED', minutes: ` ${ENGAGEMENT_CALL_MINUTES_MAX} `, notes: '  call back Friday ' })).toEqual({
      outcome: 'CONNECTED',
      minutes: 600,
      notes: 'call back Friday',
    });
  });

  it('asks for an outcome when none is picked', () => {
    expect(issues(schema, { outcome: '', minutes: '1', notes: '' })).toEqual(['outcome: engagement.call.outcomeRequired']);
  });

  it.each(['-1', '601', '2.5', '', '   ', 'ten'])('refuses %p minutes', (minutes) => {
    expect(issues(schema, { outcome: 'BUSY', minutes, notes: '' })).toEqual(['minutes: engagement.call.minutesInvalid']);
  });

  it('refuses notes past the limit, counted after trimming', () => {
    expect(issues(schema, { outcome: 'BUSY', minutes: '0', notes: `  ${'x'.repeat(ENGAGEMENT_NOTE_MAX)}  ` })).toEqual([]);
    expect(issues(schema, { outcome: 'BUSY', minutes: '0', notes: 'x'.repeat(ENGAGEMENT_NOTE_MAX + 1) })).toEqual(['notes: engagement.call.notesTooLong']);
  });
});

describe('makeEngagementAudienceSchema', () => {
  const schema = makeEngagementAudienceSchema(t);

  it('accepts a trimmed name with no description', () => {
    expect(schema.parse({ name: '  Quiet hosts ', description: '' })).toEqual({ name: 'Quiet hosts', description: '' });
  });

  it('asks for a name, and keeps it and the description within their limits', () => {
    expect(issues(schema, { name: '   ', description: '' })).toEqual(['name: engagement.audience.nameRequired']);
    expect(issues(schema, { name: 'x'.repeat(ENGAGEMENT_AUDIENCE_NAME_MAX + 1), description: '' })).toEqual(['name: engagement.audience.nameTooLong']);
    expect(issues(schema, { name: 'L', description: 'x'.repeat(ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX + 1) })).toEqual([
      'description: engagement.audience.descriptionTooLong',
    ]);
  });

  it('matches the server limits', () => {
    expect([ENGAGEMENT_NOTE_MAX, ENGAGEMENT_CALL_MINUTES_MAX, ENGAGEMENT_AUDIENCE_NAME_MAX, ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX, ENGAGEMENT_AUDIENCE_MAX_PARTNERS]).toEqual([
      1000, 600, 120, 500, 1000,
    ]);
  });
});

describe('makeEngagementSettingsSchema', () => {
  const schema = makeEngagementSettingsSchema(t);

  it('reads the window as whole days at both ends of the range', () => {
    expect(schema.parse({ inactive_after_days: ' 30 ', highlight_inactive: true })).toEqual({ inactive_after_days: 30, highlight_inactive: true });
    expect(schema.parse({ inactive_after_days: '1', highlight_inactive: false })).toEqual({ inactive_after_days: 1, highlight_inactive: false });
    expect(schema.parse({ inactive_after_days: '365', highlight_inactive: true }).inactive_after_days).toBe(365);
  });

  it.each(['0', '366', '7.5', '', 'a month'])('refuses %p days, naming the range', (days) => {
    expect(issues(schema, { inactive_after_days: days, highlight_inactive: true })).toEqual(['inactive_after_days: engagement.settings.daysInvalid:1|365']);
  });

  it('matches the server range', () => {
    expect(ENGAGEMENT_INACTIVE_DAYS).toEqual({ min: 1, max: 365 });
  });
});
