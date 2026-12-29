import { act, renderHook } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import { logs } from '@duncit/logs';

import { useContactCheck, useSignupPhoneCheck } from '@/hooks/useSignupContactCheck';
import { isContactFree, type ContactLookup } from '@/services/auth.service';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/auth.service');
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockedFree = jest.mocked(isContactFree);
const EMAIL: ContactLookup = {
  channel: 'EMAIL',
  email: 'riya@duncit.com',
  phoneExtension: '+91',
  phoneNumber: '',
};

/** Past the pause the check waits for typing to stop. */
const settle = () => act(async () => jest.advanceTimersByTimeAsync(2000));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('useContactCheck', () => {
  it('asks once the typing stops and says whether the address is free', async () => {
    mockedFree.mockResolvedValue(true);
    const { result } = renderHook(() => useContactCheck(EMAIL));
    await settle();

    expect(mockedFree).toHaveBeenCalledWith(EMAIL);
    expect(result.current).toBe('AVAILABLE');
  });

  it('asks nothing about something half typed', async () => {
    const { result } = renderHook(() => useContactCheck({ ...EMAIL, email: 'riya@' }));
    await settle();

    expect(mockedFree).not.toHaveBeenCalled();
    expect(result.current).not.toBe('AVAILABLE');
  });

  it('logs a failed ask and gives no verdict', async () => {
    const report = jest.spyOn(logs.mobileApp, 'error');
    mockedFree.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useContactCheck(EMAIL));
    await settle();

    expect(report).toHaveBeenCalledWith('useContactCheck', 'availability', {
      error: expect.any(Error),
      candidate: 'riya@duncit.com',
    });
    expect(result.current).not.toBe('TAKEN');
    expect(result.current).not.toBe('AVAILABLE');
    report.mockRestore();
  });
});

describe('useSignupPhoneCheck', () => {
  it('asks signed in, so the account’s own number is not read as taken', async () => {
    jest.mocked(graphqlRequest).mockResolvedValue({
      signupContactAvailability: { phone_available: true },
    } as never);
    const { result } = renderHook(() => {
      const { control } = useForm({ defaultValues: { extension: '+91', number: '9845012345' } });
      return useSignupPhoneCheck(control, { extension: 'extension', number: 'number' });
    });
    await settle();

    expect(graphqlRequest).toHaveBeenCalledWith(
      expect.anything(),
      { ext: '+91', num: '9845012345' },
      { auth: true },
    );
    expect(result.current).toBe('AVAILABLE');
  });
});

describe('useSignupPhoneCheck when the server cannot be asked', () => {
  it('logs the failure and leaves the number usable', async () => {
    const report = jest.spyOn(logs.mobileApp, 'error');
    jest.mocked(graphqlRequest).mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => {
      const { control } = useForm({ defaultValues: { extension: '+91', number: '9845012345' } });
      return useSignupPhoneCheck(control, { extension: 'extension', number: 'number' });
    });
    await settle();

    expect(report).toHaveBeenCalledWith('useSignupPhoneCheck', 'availability', {
      error: expect.any(Error),
      candidate: expect.anything(),
    });
    expect(result.current).not.toBe('TAKEN');
    report.mockRestore();
  });
});
