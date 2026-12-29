import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { EMPTY_RECORD, recordConsentSchema, toRecordInput, type RecordConsentValues } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const good: RecordConsentValues = { answer: 'YES', proof_source: 'EVENT', proof: 'Signed the sheet at the desk' };
const problems = (over: Partial<RecordConsentValues>, blocked = false): Record<string, string> => {
  const result = recordConsentSchema(t, blocked).safeParse({ ...good, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

describe('recording an answer', () => {
  it('lets a whole one through', () => {
    expect(problems({})).toEqual({});
    expect(problems({ answer: 'NO' }, true)).toEqual({});
  });

  it('asks for the answer and where it was given', () => {
    expect(problems(EMPTY_RECORD)).toEqual({ answer: 'Choose one', proof_source: 'Choose one', proof: 'Write 10 to 500 characters' });
  });

  it.each(['too short', '          ', 'x'.repeat(501)])('holds the proof to its length (%#)', (proof) => {
    expect(problems({ proof })).toEqual({ proof: 'Write 10 to 500 characters' });
  });

  it('refuses a yes for somebody who asked to stop', () => {
    expect(problems({}, true)).toEqual({ answer: 'They asked to stop, so only they can turn marketing back on. You can still record a no.' });
  });

  it('is sent as the server takes it', () => {
    expect(toRecordInput({ ...good, proof: '  Signed the sheet at the desk  ' }, { channel: 'EMAIL', address: 'asha@x.com' })).toEqual({
      channel: 'EMAIL',
      address: 'asha@x.com',
      agreed: true,
      proof_source: 'EVENT',
      proof: 'Signed the sheet at the desk',
    });
    expect(toRecordInput({ ...good, answer: 'NO' }, { channel: 'WHATSAPP', address: '919876500001' }).agreed).toBe(false);
  });
});
