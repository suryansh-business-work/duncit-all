import {
  MobileRequestEmailVerificationOtpDocument,
  MobileVerifyEmailVerificationOtpDocument,
} from '@/graphql/account';
import {
  requestEmailVerificationOtp,
  verifyEmailVerificationOtp,
} from '@/services/email-verification.service';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

describe('email verification calls', () => {
  it('mails a code and hands the whole answer on, for the clocks', async () => {
    const answer = { ok: true, dev_otp: '123456', expires_at: null, resend_after_seconds: 60 };
    mockRequest.mockResolvedValueOnce({ requestEmailVerificationOtp: answer });
    expect(await requestEmailVerificationOtp()).toEqual({ devOtp: '123456', answer });
    expect(mockRequest).toHaveBeenCalledWith(MobileRequestEmailVerificationOtpDocument, undefined, {
      auth: true,
    });
    const real = { ...answer, dev_otp: null };
    mockRequest.mockResolvedValueOnce({ requestEmailVerificationOtp: real });
    expect((await requestEmailVerificationOtp()).devOtp).toBeNull();
  });

  it('confirms the code and reads the account again, so the Home banner goes', async () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    useMeStore.setState({ refetch });
    mockRequest.mockResolvedValue({ verifyEmailVerificationOtp: { is_email_verified: true } });
    expect(await verifyEmailVerificationOtp('123456')).toBe(true);
    expect(mockRequest).toHaveBeenCalledWith(
      MobileVerifyEmailVerificationOtpDocument,
      { otp: '123456' },
      { auth: true },
    );
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
