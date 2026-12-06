import { renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VerificationOptionsDocument } from '@/graphql/verification';
import { graphqlRequest } from '@/services/graphql.client';
import { useVerificationOptions } from '@/hooks/useVerificationOptions';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => {
  mockRequest.mockReset();
});

describe('useVerificationOptions', () => {
  it('is null until the options land, then hands back what the vendor can check', async () => {
    mockRequest.mockResolvedValue({
      myVerificationOptions: { aadhaar_otp: true, pan_auto_check: false },
    });
    const { result } = renderHook(() => useVerificationOptions());
    expect(result.current).toBeNull();
    await waitFor(() =>
      expect(result.current).toEqual({ aadhaar_otp: true, pan_auto_check: false }),
    );
    expect(mockRequest).toHaveBeenCalledWith(VerificationOptionsDocument, undefined, {
      auth: true,
    });
  });

  it('stays null (manual review) and logs when the options cannot be read', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('down');
    mockRequest.mockRejectedValue(error);
    const { result } = renderHook(() => useVerificationOptions());
    await waitFor(() => expect(warn).toHaveBeenCalledWith('verification', 'options', { error }));
    expect(result.current).toBeNull();
    warn.mockRestore();
  });

  it('drops an answer that lands after the screen has gone', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mockRequest.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = renderHook(() => useVerificationOptions());
    unmount();
    resolve({ myVerificationOptions: { aadhaar_otp: true, pan_auto_check: true } });
    await Promise.resolve();
    expect(result.current).toBeNull();
  });
});
