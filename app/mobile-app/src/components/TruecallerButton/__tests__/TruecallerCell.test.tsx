import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { logs } from '@duncit/logs';

import { TruecallerCell } from '@/components/TruecallerButton';
import { useTruecallerNative, isTruecallerLinked } from '../useTruecallerNative';
import { loginWithTruecaller, truecallerIds } from '@/services/truecaller.service';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
const mockAuthenticate = jest.fn();
jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: { authenticate: jest.Mock }) => unknown) =>
    selector({ authenticate: mockAuthenticate }),
}));
jest.mock('@/services/truecaller.service');
jest.mock('../useTruecallerNative', () => ({
  isTruecallerLinked: jest.fn(),
  useTruecallerNative: jest.fn(),
}));

const mockedLinked = jest.mocked(isTruecallerLinked);
const mockedNative = jest.mocked(useTruecallerNative);
const mockedIds = jest.mocked(truecallerIds);
const mockedLogin = jest.mocked(loginWithTruecaller);

const open = jest.fn();
let handlers: Parameters<typeof useTruecallerNative>[1];
const IDS = { androidClientId: 'android-client', iosAppKey: 'key', iosAppLink: 'link' };
const PROOF = { platform: 'ANDROID' } as never;

const onError = jest.fn();
const renderCell = (intent: 'SIGN_IN' | 'SIGN_UP' = 'SIGN_IN') =>
  renderWithProviders(<TruecallerCell intent={intent} onError={onError} />);
const button = () => screen.findByTestId('truecaller-auth-button');
const run = async (fn: () => unknown) => {
  await act(async () => {
    fn();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
  mockedLinked.mockReturnValue(true);
  mockedIds.mockResolvedValue(IDS as never);
  open.mockResolvedValue(true);
  mockedNative.mockImplementation((_ids, given) => {
    handlers = given;
    return { ready: true, open };
  });
});

describe('TruecallerCell', () => {
  it('draws nothing, and asks for nothing, in a build without the SDK', () => {
    mockedLinked.mockReturnValue(false);
    renderCell();
    expect(screen.queryByTestId('truecaller-auth-button')).toBeNull();
    expect(mockedIds).not.toHaveBeenCalled();
  });

  it('draws nothing when Tech holds no identifiers for the platform', async () => {
    mockedIds.mockResolvedValue({ androidClientId: '' } as never);
    renderCell();
    await run(() => undefined);
    expect(screen.queryByTestId('truecaller-auth-button')).toBeNull();

    mockedIds.mockResolvedValue(null as never);
    renderCell();
    await run(() => undefined);
    expect(screen.queryByTestId('truecaller-auth-button')).toBeNull();
  });

  it('needs both iOS identifiers on iOS', async () => {
    Platform.OS = 'ios';
    renderCell('SIGN_UP');
    expect((await button()).props['aria-label']).toBe('Sign up with Truecaller');
  });

  it('logs identifiers that could not be read', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn');
    mockedIds.mockRejectedValue(new Error('offline'));
    renderCell();
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('TruecallerCell', 'truecallerIds', {
        error: expect.any(Error),
      }),
    );
    warn.mockRestore();
  });
});

describe('TruecallerButton', () => {
  it('opens Truecaller and signs a known number straight in', async () => {
    mockedLogin.mockResolvedValue({
      kind: 'SIGNED_IN',
      auth: { token: 't', surveyCompleted: true },
    } as never);
    renderCell();
    fireEvent.press(await button());
    expect(open).toHaveBeenCalled();

    await run(() => handlers.onProof(PROOF));
    expect(mockedLogin).toHaveBeenCalledWith(PROOF);
    expect(mockAuthenticate).toHaveBeenCalledWith('t', true);
  });

  it('sends an unknown number to signup with its proof', async () => {
    mockedLogin.mockResolvedValue({ kind: 'SIGNUP', proof: { whatsapp_token: 'w' } } as never);
    renderCell();
    await button();
    await run(() => handlers.onProof(PROOF));

    expect(mockNavigate).toHaveBeenCalledWith('Signup', {
      truecallerSignup: { whatsapp_token: 'w' },
    });
  });

  it('says when the sign-in is refused', async () => {
    mockedLogin.mockRejectedValue(new Error('refused'));
    renderCell();
    await button();
    await run(() => handlers.onProof(PROOF));

    expect(onError).toHaveBeenCalledWith('refused');
  });

  it('says so when the app is not on the phone', async () => {
    open.mockResolvedValue(false);
    renderCell();
    const tile = await button();
    await run(() => fireEvent.press(tile));

    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('says so when Truecaller fails to open', async () => {
    open.mockRejectedValue(new Error('boom'));
    renderCell();
    const tile = await button();
    await run(() => fireEvent.press(tile));

    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('shows an SDK failure only when the person had pressed', async () => {
    renderCell();
    const tile = await button();
    await run(() => handlers.onFailure('cannot start'));
    expect(onError).not.toHaveBeenCalled();

    await run(() => fireEvent.press(tile));
    await run(() => handlers.onFailure('cancelled'));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('cannot be pressed until the SDK is ready', async () => {
    mockedNative.mockReturnValue({ ready: false, open });
    renderCell();
    const tile = await button();
    fireEvent.press(tile);

    expect(tile.props['aria-disabled']).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
});
