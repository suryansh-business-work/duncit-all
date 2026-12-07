import { describe, expect, it } from 'vitest';

import { otpStepCopy } from '../src';

describe('otpStepCopy', () => {
  it('uses the Aadhaar ids and copy when a card names none', () => {
    expect(otpStepCopy({})).toEqual({
      testIdPrefix: 'verification-aadhaar',
      sentKey: 'verification.otpSent',
      backKey: 'verification.changeNumber',
    });
  });

  it('keeps what the phone / WhatsApp card names', () => {
    expect(
      otpStepCopy({ testIdPrefix: 'verification-phone', sentKey: 'verification.codeSentSms', backKey: 'verification.sendNewCode' }),
    ).toEqual({ testIdPrefix: 'verification-phone', sentKey: 'verification.codeSentSms', backKey: 'verification.sendNewCode' });
  });
});
