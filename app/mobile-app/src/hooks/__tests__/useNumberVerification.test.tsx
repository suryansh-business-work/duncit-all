import { act, renderHook } from '@testing-library/react-native';

import {
  ConfirmMyNumberVerificationOtpDocument,
  RequestMyNumberVerificationOtpDocument,
} from '@/graphql/verification';
import { ContactPhoneField } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useNumberVerification } from '@/hooks/useNumberVerification';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const AUTH = { auth: true };

function setup() {
  const reload = jest.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useNumberVerification(reload));
  return { reload, ...hook };
}

beforeEach(() => mockRequest.mockReset());

describe('useNumberVerification', () => {
  it('asks for an SMS code for the phone and answers the test code', async () => {
    mockRequest.mockResolvedValue({ requestMyNumberVerificationOtp: { test_code: '123456' } });
    const { result } = setup();
    let code: string | null = null;
    await act(async () => {
      code = await result.current.request('PHONE');
    });
    expect(code).toBe('123456');
    expect(mockRequest).toHaveBeenCalledWith(
      RequestMyNumberVerificationOtpDocument,
      { field: ContactPhoneField.Phone },
      AUTH,
    );
    expect(result.current.busyField).toBeNull();
  });

  it('answers null when a real provider sent the code', async () => {
    mockRequest.mockResolvedValue({ requestMyNumberVerificationOtp: { test_code: null } });
    const { result } = setup();
    let code: string | null = 'x';
    await act(async () => {
      code = await result.current.request('WHATSAPP');
    });
    expect(code).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      RequestMyNumberVerificationOtpDocument,
      { field: ContactPhoneField.Whatsapp },
      AUTH,
    );
  });

  it('confirms the trimmed code, then re-reads the verifications', async () => {
    mockRequest.mockResolvedValue({
      confirmMyNumberVerificationOtp: { type: 'WHATSAPP', status: 'VERIFIED_BY_APP' },
    });
    const { result, reload } = setup();
    await act(async () => {
      await result.current.confirm('WHATSAPP', ' 654321 ');
    });
    expect(mockRequest).toHaveBeenCalledWith(
      ConfirmMyNumberVerificationOtpDocument,
      { field: ContactPhoneField.Whatsapp, otp: '654321' },
      AUTH,
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.busyField).toBeNull();
  });

  it('passes a refusal on, does not re-read, and is no longer busy', async () => {
    mockRequest.mockRejectedValue(new Error('Incorrect code'));
    const { result, reload } = setup();
    await act(async () => {
      await expect(result.current.confirm('PHONE', '000000')).rejects.toThrow('Incorrect code');
    });
    expect(reload).not.toHaveBeenCalled();
    expect(result.current.busyField).toBeNull();
  });

  it('is busy for the field while the request is on its way', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mockRequest.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = setup();
    let pending: Promise<string | null> = Promise.resolve(null);
    act(() => {
      pending = result.current.request('PHONE');
    });
    expect(result.current.busyField).toBe('PHONE');
    await act(async () => {
      resolve({ requestMyNumberVerificationOtp: { test_code: null } });
      await pending;
    });
    expect(result.current.busyField).toBeNull();
  });
});
