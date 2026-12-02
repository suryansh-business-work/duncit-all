import { describe, expect, it } from 'vitest';
import { EMPTY_EXCLUSIONS, MAX_NAME, exclusionsSchema, toExclusionsInput, type ExclusionsValues } from './exclusions-form.types';

const schema = exclusionsSchema({ nothing: 'nothing', both: 'both', tooLong: 'tooLong', reasonRequired: 'reasonRequired', reasonTooLong: 'reasonTooLong' });
const issues = (over: Partial<ExclusionsValues>) => {
  const result = schema.safeParse({ ...EMPTY_EXCLUSIONS, reason: 'new KYC screen', ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('Clickstream exclusions', () => {
  it('changes at least one list', () => {
    expect(issues({})).toEqual(['add_screens:nothing']);
    expect(issues({ add_components: 'pan-input' })).toEqual([]);
  });

  it('never adds and lifts the same name at once', () => {
    expect(issues({ add_screens: 'Kyc, Wallet', remove_screens: 'Wallet' })).toEqual(['remove_screens:both']);
    expect(issues({ add_components: 'a', remove_components: 'a' })).toEqual(['remove_components:both']);
  });

  it('keeps names to the length the server stores', () => {
    expect(issues({ add_screens: 'x'.repeat(MAX_NAME + 1) })).toEqual(['add_screens:tooLong']);
  });

  it('sends each list split and trimmed', () => {
    expect(toExclusionsInput({ ...EMPTY_EXCLUSIONS, add_screens: 'Kyc\nBankDetails', reason: ' compliance ' })).toEqual({
      add_screens: ['Kyc', 'BankDetails'],
      remove_screens: [],
      add_components: [],
      remove_components: [],
      reason: 'compliance',
    });
  });
});
