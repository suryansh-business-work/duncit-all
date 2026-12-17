import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useIsFocused } from '@react-navigation/native';

import { readCameraCredentials } from '../lan/credentials';
import { useCameraCredentials } from '../network/useCameraCredentials';

jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }));
jest.mock('../lan/credentials', () => ({ readCameraCredentials: jest.fn() }));

const focused = jest.mocked(useIsFocused);
const read = jest.mocked(readCameraCredentials);
const SIGN_IN = { username: 'admin', password: 'cam-secret' };

beforeEach(() => {
  focused.mockReturnValue(true);
  read.mockReset();
});

describe('useCameraCredentials', () => {
  it('reads the camera’s sign-in from this phone’s secure store by its address', async () => {
    read.mockResolvedValue(SIGN_IN);
    const { result } = renderHook(() => useCameraCredentials('192.168.1.20', 554));
    expect(result.current).toEqual({ loaded: false, credentials: null });
    await waitFor(() => expect(result.current).toEqual({ loaded: true, credentials: SIGN_IN }));
    expect(read).toHaveBeenCalledWith('192.168.1.20', 554);
  });

  it('says loaded with nothing when no password was saved on this phone', async () => {
    read.mockResolvedValue(null);
    const { result } = renderHook(() => useCameraCredentials('192.168.1.20', 554));
    await waitFor(() => expect(result.current).toEqual({ loaded: true, credentials: null }));
  });

  it('reads again on coming back to the screen, keeping the same sign-in object when nothing changed', async () => {
    read.mockResolvedValue(SIGN_IN);
    const { result, rerender } = renderHook(() => useCameraCredentials('192.168.1.20', 554));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const first = result.current;
    focused.mockReturnValue(false);
    rerender({});
    read.mockResolvedValue({ ...SIGN_IN });
    focused.mockReturnValue(true);
    rerender({});
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(result.current).toBe(first);
    read.mockResolvedValue({ username: 'admin', password: 'new-secret' });
    focused.mockReturnValue(false);
    rerender({});
    focused.mockReturnValue(true);
    rerender({});
    await waitFor(() => expect(result.current.credentials?.password).toBe('new-secret'));
  });

  it('picks up a password saved since the last look', async () => {
    read.mockResolvedValue(null);
    const { result, rerender } = renderHook(() => useCameraCredentials('192.168.1.20', 554));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    read.mockResolvedValue(SIGN_IN);
    focused.mockReturnValue(false);
    rerender({});
    focused.mockReturnValue(true);
    rerender({});
    await waitFor(() => expect(result.current.credentials).toEqual(SIGN_IN));
  });

  it('drops an answer that came after the screen went away', async () => {
    let answer: (value: typeof SIGN_IN) => void = () => undefined;
    read.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result, unmount } = renderHook(() => useCameraCredentials('192.168.1.20', 554));
    unmount();
    await act(async () => answer(SIGN_IN));
    expect(result.current).toEqual({ loaded: false, credentials: null });
  });
});
