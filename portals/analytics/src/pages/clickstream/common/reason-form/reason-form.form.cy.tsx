import { describe, expect, it } from 'vitest';
import { MAX_REASON, MIN_REASON, reasonSchema } from './reason-form.types';

const schema = reasonSchema({ required: 'required', tooLong: 'tooLong' });
const issues = (reason: string) => {
  const result = schema.safeParse({ reason });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('a reason for the audit log', () => {
  it('accepts a real sentence and trims it', () => {
    expect(issues('Investigating a payment complaint')).toEqual([]);
    expect(schema.parse({ reason: '  checking a crash  ' })).toEqual({ reason: 'checking a crash' });
  });

  it('is never empty, only spaces, or shorter than the server accepts', () => {
    expect(issues('')).toEqual(['required']);
    expect(issues('    ')).toEqual(['required']);
    expect(issues(' ab ')).toEqual(['required']);
    expect(issues('x'.repeat(MIN_REASON))).toEqual([]);
  });

  it('stops at the longest reason the log keeps in full', () => {
    expect(issues('x'.repeat(MAX_REASON))).toEqual([]);
    expect(issues('x'.repeat(MAX_REASON + 1))).toEqual(['tooLong']);
  });
});
