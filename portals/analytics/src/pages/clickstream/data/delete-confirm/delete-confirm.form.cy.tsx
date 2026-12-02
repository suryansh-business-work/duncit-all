import { describe, expect, it } from 'vitest';
import { MAX_REASON } from '../../common/reason-form';
import { CONFIRM_WORD, deleteConfirmSchema } from './delete-confirm.types';

const schema = deleteConfirmSchema({ wordMismatch: 'wordMismatch', reasonRequired: 'reasonRequired', reasonTooLong: 'reasonTooLong' });
const issues = (word: string, reason: string) => {
  const result = schema.safeParse({ word, reason });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('confirming a Clickstream deletion', () => {
  it('goes ahead only with the word typed exactly and a reason', () => {
    expect(CONFIRM_WORD).toBe('DELETE');
    expect(issues('DELETE', 'GDPR erasure request #42')).toEqual([]);
    expect(issues('  DELETE ', 'trim is fine')).toEqual([]);
  });

  it('refuses a near miss of the word', () => {
    expect(issues('delete', 'reason')).toEqual(['word:wordMismatch']);
    expect(issues('DELET', 'reason')).toEqual(['word:wordMismatch']);
    expect(issues('', 'reason')).toEqual(['word:wordMismatch']);
  });

  it('needs a reason the audit log can keep', () => {
    expect(issues('DELETE', '   ')).toEqual(['reason:reasonRequired']);
    expect(issues('DELETE', 'x'.repeat(MAX_REASON + 1))).toEqual(['reason:reasonTooLong']);
  });
});
