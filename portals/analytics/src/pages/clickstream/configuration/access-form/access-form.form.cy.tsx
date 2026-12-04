import { describe, expect, it } from 'vitest';
import { MAX_PERSON_GRANT_DAYS, accessSchema, emptyAccess, toAccessInput, type AccessValues } from './access-form.types';

const NOW = new Date('2026-12-02T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const schema = accessSchema({ subjectRequired: 'subjectRequired', permissionsRequired: 'permissionsRequired', noteTooLong: 'noteTooLong', personEnd: 'personEnd' }, () => NOW);
const grant = (over: Partial<AccessValues>): AccessValues => ({ ...emptyAccess('USER'), subject: 'u1', permissions: ['clickstream.replays.view'], expires_at: new Date(NOW.getTime() + 7 * DAY), ...over });
const issues = (values: AccessValues) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('Clickstream access', () => {
  it('grants a person permissions until a date', () => {
    expect(issues(grant({}))).toEqual([]);
  });

  it('needs somebody and at least one permission', () => {
    expect(issues(grant({ subject: ' ' }))).toEqual(['subject:subjectRequired']);
    expect(issues(grant({ permissions: [] }))).toEqual(['permissions:permissionsRequired']);
  });

  it(`ends a person's grant in the future and within ${MAX_PERSON_GRANT_DAYS} days`, () => {
    expect(issues(grant({ expires_at: null }))).toEqual(['expires_at:personEnd']);
    expect(issues(grant({ expires_at: new Date(NOW.getTime() - DAY) }))).toEqual(['expires_at:personEnd']);
    expect(issues(grant({ expires_at: new Date(NOW.getTime() + 91 * DAY) }))).toEqual(['expires_at:personEnd']);
  });

  it('lets a role hold its permissions without an end, and never sends one', () => {
    const role = grant({ subject_type: 'ROLE', subject: 'ANALYTICS_MANAGER', expires_at: null });
    expect(issues(role)).toEqual([]);
    expect(toAccessInput({ ...role, expires_at: new Date(NOW.getTime() + DAY), note: '  ' })).toEqual({
      subject_type: 'ROLE',
      subject: 'ANALYTICS_MANAGER',
      permissions: ['clickstream.replays.view'],
      note: null,
      expires_at: null,
    });
  });
});
