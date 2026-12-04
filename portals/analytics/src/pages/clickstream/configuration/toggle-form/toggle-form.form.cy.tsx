import { describe, expect, it } from 'vitest';
import { EMPTY_TOGGLE, toggleSchema, toToggleInput } from './toggle-form.types';

const NOW = new Date('2026-12-02T10:00:00.000Z');
const schema = toggleSchema({ reasonRequired: 'reasonRequired', reasonTooLong: 'reasonTooLong', untilRequired: 'untilRequired', untilFuture: 'untilFuture' }, () => NOW);
const issues = (values: Partial<typeof EMPTY_TOGGLE>) => {
  const result = schema.safeParse({ ...EMPTY_TOGGLE, reason: 'incident 42', ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('turning a Clickstream switch on or off', () => {
  it('needs a reason, and nothing more for a lasting change', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ reason: 'no' })).toEqual(['reason:reasonRequired']);
  });

  it('needs a future end for a temporary change', () => {
    expect(issues({ temporary: true, until: null })).toEqual(['until:untilRequired']);
    expect(issues({ temporary: true, until: new Date('2026-12-02T09:59:00.000Z') })).toEqual(['until:untilFuture']);
    expect(issues({ temporary: true, until: new Date('2026-12-03T10:00:00.000Z') })).toEqual([]);
  });

  it('sends the end only for a temporary change', () => {
    const until = new Date('2026-12-03T10:00:00.000Z');
    expect(toToggleInput('live_activity', true, { reason: ' outage ', temporary: true, until })).toEqual({
      key: 'live_activity',
      enabled: true,
      reason: 'outage',
      expires_at: '2026-12-03T10:00:00.000Z',
    });
    expect(toToggleInput('live_activity', false, { reason: 'done', temporary: false, until }).expires_at).toBeNull();
  });
});
