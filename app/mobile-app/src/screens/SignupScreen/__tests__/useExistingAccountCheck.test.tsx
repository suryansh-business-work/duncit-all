import { act, renderHook } from '@testing-library/react-native';

import { socialSignupStatus } from '@/services/auth.service';
import { useExistingAccountCheck } from '../useExistingAccountCheck';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/services/auth.service');

const mockedStatus = jest.mocked(socialSignupStatus);
const CREDENTIAL = { provider: 'GOOGLE' as const, idToken: 'idtok' };

beforeEach(() => jest.clearAllMocks());

describe('useExistingAccountCheck', () => {
  it('asks once however fast the button is pressed', async () => {
    mockedStatus.mockResolvedValue({ exists: false, email: 'a@b.com' });
    const onNew = jest.fn();
    const { result } = renderHook(() => useExistingAccountCheck(jest.fn()));

    await act(async () => {
      await Promise.all([
        result.current.check(CREDENTIAL, onNew),
        result.current.check(CREDENTIAL, onNew),
      ]);
    });
    expect(mockedStatus).toHaveBeenCalledTimes(1);
    expect(onNew).toHaveBeenCalledWith('a@b.com');
  });

  it('logs nobody in when no account is waiting, and drops one that is dismissed', async () => {
    mockedStatus.mockResolvedValue({ exists: true, email: 'a@b.com' });
    const { result } = renderHook(() => useExistingAccountCheck(jest.fn()));
    act(() => result.current.logIn());
    expect(mockNavigate).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.check(CREDENTIAL, jest.fn());
    });
    expect(result.current.existing?.email).toBe('a@b.com');
    act(() => result.current.dismiss());
    expect(result.current.existing).toBeNull();
  });
});
