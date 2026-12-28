import { describe, expect, it } from 'vitest';
import { legalDetailsDemo } from '../src/demos/forms/legal-details-demo';

type Answer = { Missing: string[]; Verdict: string | string[] };
const demo = legalDetailsDemo as unknown as { mock: Record<string, string>; compute: (mock: unknown) => Answer };

describe('the legal details demo', () => {
  it('names the missing detail and refuses the short phone number', () => {
    const answer = demo.compute(demo.mock);
    expect(answer.Missing).toEqual(['registered_address']);
    expect(answer.Verdict).toEqual(['registered_address — shell.legalDetails.required', 'support_phone — shell.legalDetails.phoneInvalid']);
  });

  it('accepts a complete record without a GSTIN', () => {
    const answer = demo.compute({ ...demo.mock, registered_address: '1 Test Road', support_phone: '+91 9000000000' });
    expect(answer).toEqual({ Missing: [], Verdict: 'accepted' });
  });
});
