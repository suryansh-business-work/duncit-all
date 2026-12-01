import { describe, expect, it } from 'vitest';
import { answerInput, buildDecisionSchema, NOTE_MAX } from './decision.types';

const t = (key: string) => key;
const options = [
  { key: 'reel', label: 'A reel' },
  { key: 'post', label: 'A post' },
];
const issues = (choices: typeof options, values: Record<string, unknown>) => {
  const result = buildDecisionSchema({ options: choices }, t as never).safeParse({ approve: true, choice: '', note: '', ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('the answer to a request', () => {
  it('names one of the options when it asks which', () => {
    expect(issues(options, {})).toEqual(['choice: workflows.step.required']);
    expect(issues(options, { choice: 'story' })).toEqual(['choice: workflows.step.required']);
    expect(issues(options, { choice: 'reel' })).toEqual([]);
    expect(issues([], {})).toEqual([]);
  });

  it('can be no without an option', () => {
    expect(issues(options, { approve: false })).toEqual([]);
    expect(answerInput({ approve: false, choice: 'reel', note: 'Not now' })).toEqual({ approve: false, choice: null, note: 'Not now' });
    expect(answerInput({ approve: true, choice: 'reel', note: '' })).toEqual({ approve: true, choice: 'reel', note: '' });
  });

  it('holds the note to the server’s length', () => {
    expect(issues([], { note: 'x'.repeat(NOTE_MAX) })).toEqual([]);
    expect(issues([], { note: 'x'.repeat(NOTE_MAX + 1) })).toEqual(['note: workflows.approvals.noteLong']);
  });
});
