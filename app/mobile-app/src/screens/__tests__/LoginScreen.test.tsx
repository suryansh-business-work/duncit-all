import type { ReactNode } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { LoginScreen } from '@/screens/LoginScreen';
import {
  isContactFree,
  linkGoogleAccount,
  login,
  loginWithGoogle,
  loginWithOtp,
  requestLoginOtp,
} from '@/services/auth.service';
import { useLoginDraftStore } from '@/stores/login-draft.store';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockGoBack = jest.fn();
const mockReplace = jest.fn();
let mockRouteParams: Record<string, unknown> | undefined;
let mockStackRoutes: { name: string }[] | undefined;
let mockRouteNames: string[];
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    push: mockPush,
    goBack: mockGoBack,
    replace: mockReplace,
    getState: () =>
      mockStackRoutes ? { routes: mockStackRoutes, routeNames: mockRouteNames } : undefined,
  }),
  useRoute: () => ({ params: mockRouteParams }),
}));

const mockAuthenticate = jest.fn();
jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: { authenticate: jest.Mock }) => unknown) =>
    selector({ authenticate: mockAuthenticate }),
}));

jest.mock('@/services/auth.service');
jest.mock('@/components/AuthScaffold', () => ({
  AuthScaffold: ({
    children,
    testID,
    title,
    subtitle,
    topAction,
  }: {
    children: ReactNode;
    testID?: string;
    title: string;
    subtitle?: string;
    topAction?: ReactNode;
  }) => {
    const { Text, View } = jest.requireActual('react-native');
    return (
      <View testID={testID}>
        <Text testID="title">{title}</Text>
        {subtitle ? <Text testID="subtitle">{subtitle}</Text> : null}
        {topAction}
        {children}
      </View>
    );
  },
}));
jest.mock('@/components/LegalLinks', () => ({
  LegalLinks: () => {
    const { View } = jest.requireActual('react-native');
    return <View testID="legal-links" />;
  },
}));
jest.mock('@/components/SocialRoundButtons', () => ({
  SocialRoundButtons: ({
    onCredential,
    onError,
  }: {
    onCredential: (c: unknown) => void;
    onError: (message: string) => void;
  }) => {
    const { Text } = jest.requireActual('react-native');
    return (
      <>
        <Text
          testID="google-btn"
          onPress={() => onCredential({ provider: 'GOOGLE', idToken: 'idtok' })}
        >
          g
        </Text>
        <Text testID="social-error" onPress={() => onError('No Google here')}>
          e
        </Text>
      </>
    );
  },
}));

const mockedFree = jest.mocked(isContactFree);
const mockedLogin = jest.mocked(login);
const mockedGoogle = jest.mocked(loginWithGoogle);
const mockedOtpRequest = jest.mocked(requestLoginOtp);
const mockedOtpLogin = jest.mocked(loginWithOtp);

const EMAIL = {
  channel: 'EMAIL' as const,
  email: 'riya@duncit.com',
  phoneExtension: '+91',
  phoneNumber: '',
};
const PHONE = {
  channel: 'PHONE' as const,
  email: '',
  phoneExtension: '+91',
  phoneNumber: '9876543210',
};

const outcome = (over: Record<string, unknown> = {}) => ({
  registered: true,
  sent: true,
  expiresInMinutes: 5,
  answer: { expires_at: null, resend_after_seconds: 0 },
  testCode: null,
  ...over,
});

const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};
const type = async (testID: string, value: string) => {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), value);
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = undefined;
  mockStackRoutes = [{ name: 'Login' }];
  mockRouteNames = ['Login', 'Signup', 'Intro'];
  useLoginDraftStore.setState({ contact: null });
});

/** A method step is its own stack entry, with the answer to the first one kept. */
const renderStep = async (
  step: 'PASSWORD' | 'OTP',
  contact = EMAIL as typeof EMAIL | typeof PHONE,
) => {
  useLoginDraftStore.setState({ contact });
  mockRouteParams = { step };
  renderWithProviders(<LoginScreen />);
  await act(async () => undefined);
};

describe('LoginScreen — one box', () => {
  it('greets, and offers the way to join and the legal line', () => {
    renderWithProviders(<LoginScreen />);
    expect(screen.getByTestId('title')).toHaveTextContent('Welcome back');
    expect(screen.getByTestId('subtitle')).toHaveTextContent('Your next plan is waiting.');
    expect(screen.getByTestId('legal-links')).toBeTruthy();
    fireEvent.press(screen.getByTestId('go-signup'));
    expect(mockNavigate).toHaveBeenCalledWith('Signup');
  });

  it('opens the slides again from the top of the screen', () => {
    renderWithProviders(<LoginScreen />);
    expect(screen.getByTestId('login-intro')).toHaveTextContent('Getting started');
    fireEvent.press(screen.getByTestId('login-intro'));
    expect(mockNavigate).toHaveBeenCalledWith('Intro');
  });

  it('offers no slides in an app without them, nor on the later steps', async () => {
    mockRouteNames = ['Login', 'Signup'];
    const { unmount } = renderWithProviders(<LoginScreen />);
    expect(screen.queryByTestId('login-intro')).toBeNull();
    unmount();
    mockRouteNames = ['Login', 'Signup', 'Intro'];
    await renderStep('PASSWORD');
    expect(screen.queryByTestId('login-intro')).toBeNull();
  });

  it('will not continue on an empty box', async () => {
    renderWithProviders(<LoginScreen />);
    await press('login-continue');
    await waitFor(() => expect(screen.getByTestId('identifier-error')).toBeTruthy());
    expect(mockedFree).not.toHaveBeenCalled();
  });

  it.each([
    ['riya@duncit.com', EMAIL, 'PASSWORD'],
    ['9876543210', PHONE, 'OTP'],
  ])('takes a member who typed %s to the %s step', async (typed, contact, step) => {
    mockedFree.mockResolvedValue(false);
    renderWithProviders(<LoginScreen />);
    await type('field-identifier', typed);
    await press('login-continue');
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('Login', { step }));
    expect(useLoginDraftStore.getState().contact).toEqual(contact);
  });

  it('sends somebody nobody knows to signup, keeping what they typed', async () => {
    let answer: (free: boolean) => void = () => undefined;
    mockedFree.mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    renderWithProviders(<LoginScreen />);
    await type('field-identifier', 'riya@duncit.com');
    await press('login-continue');
    expect(screen.getByText('Checking…')).toBeTruthy();
    await act(async () => answer(true));
    expect(mockNavigate).toHaveBeenCalledWith('Signup');
    expect(useLoginDraftStore.getState().contact).toEqual(EMAIL);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('carries on to sign-in, and logs it, when the check cannot be made', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('offline');
    mockedFree.mockRejectedValue(error);
    renderWithProviders(<LoginScreen />);
    await type('field-identifier', 'riya@duncit.com');
    await press('login-continue');
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('Login', { step: 'PASSWORD' }));
    expect(warn).toHaveBeenCalledWith('IdentifierStep', 'isContactFree', { error });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('signs in with Google', async () => {
    mockedGoogle.mockResolvedValue({ token: 'g', surveyCompleted: false });
    renderWithProviders(<LoginScreen />);
    await press('google-btn');
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('g', false));
  });

  it('says what stopped a Google sign-in', async () => {
    renderWithProviders(<LoginScreen />);
    await press('social-error');
    expect(screen.getByTestId('login-error')).toHaveTextContent('No Google here');
  });

  it('spends a credential carried from signup on the provider login, once', async () => {
    mockedGoogle.mockResolvedValue({ token: 'g', surveyCompleted: true });
    mockRouteParams = {
      socialLogin: { idToken: 'carried-tok', email: 'a@b.com' },
    };
    const { rerender } = renderWithProviders(<LoginScreen />);
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('g', true));
    expect(mockedGoogle).toHaveBeenCalledWith('carried-tok');
    rerender(<LoginScreen />);
    expect(mockedGoogle).toHaveBeenCalledTimes(1);
  });

  it('is the one box for a method step with nothing typed behind it', () => {
    mockRouteParams = { step: 'OTP' };
    renderWithProviders(<LoginScreen />);
    expect(screen.getByTestId('login-continue')).toBeTruthy();
    expect(mockedOtpRequest).not.toHaveBeenCalled();
  });
});

describe('LoginScreen — the address already has a password account', () => {
  const refusal = () =>
    new ApiError('Log in with your email', 200, {
      code: 'EMAIL_LOGIN_REQUIRED',
      email: 'riya@duncit.com',
    });

  it('links Google when allowed, and signs in', async () => {
    mockedGoogle.mockRejectedValue(refusal());
    jest.mocked(linkGoogleAccount).mockResolvedValue({ token: 'linked', surveyCompleted: true });
    renderWithProviders(<LoginScreen />);
    await press('google-btn');
    await press('google-link-allow');

    expect(linkGoogleAccount).toHaveBeenCalledWith('idtok');
    expect(mockAuthenticate).toHaveBeenCalledWith('linked', true);
  });

  it('changes nothing when denied, and says how to get back', async () => {
    mockedGoogle.mockRejectedValue(refusal());
    renderWithProviders(<LoginScreen />);
    await press('google-btn');
    await press('google-link-deny');

    expect(screen.queryByTestId('google-link-consent')).toBeNull();
    expect(screen.getByTestId('login-error')).toBeOnTheScreen();
    expect(linkGoogleAccount).not.toHaveBeenCalled();
  });
});

describe('LoginScreen — password', () => {
  it('logs in with the address and flips the auth gate', async () => {
    mockedLogin.mockResolvedValue({ token: 't', surveyCompleted: true });
    await renderStep('PASSWORD');
    expect(screen.getByTestId('auth-chip')).toHaveTextContent('riya@duncit.com', { exact: false });
    await type('field-password', 'StrongPass123');
    await press('login-submit');
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', true));
    expect(mockedLogin).toHaveBeenCalledWith({ ...EMAIL, password: 'StrongPass123' });
  });

  it('puts the code within reach after a refused password', async () => {
    mockedLogin.mockRejectedValue(new ApiError('nope', 200, { code: 'UNAUTHENTICATED' }));
    await renderStep('PASSWORD');
    expect(screen.getByText('Email me a code instead')).toBeTruthy();
    await type('field-password', 'StrongPass123');
    await act(async () => {
      fireEvent(screen.getByTestId('field-password'), 'submitEditing');
    });
    await waitFor(() =>
      expect(screen.getByTestId('password-error')).toHaveTextContent(
        'That password does not match. Try again or use a code.',
      ),
    );
    expect(screen.getByText('Email me a code')).toBeTruthy();
    await press('login-use-code');
    expect(mockReplace).toHaveBeenCalledWith('Login', { step: 'OTP' });
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('offers a WhatsApp code to a number, and says any other failure as it is', async () => {
    mockedLogin.mockRejectedValue(new ApiError('Server is down'));
    await renderStep('PASSWORD', PHONE);
    expect(screen.getByText('Send code on WhatsApp')).toBeTruthy();
    await type('field-password', 'StrongPass123');
    await press('login-submit');
    await waitFor(() =>
      expect(screen.getByTestId('password-error')).toHaveTextContent('Server is down'),
    );
    mockedLogin.mockRejectedValue(new ApiError('nope', 200, { code: 'UNAUTHENTICATED' }));
    await press('login-submit');
    await waitFor(() => expect(screen.getByTestId('login-use-code')).toBeTruthy());
    expect(screen.getByText('Send code on WhatsApp')).toBeTruthy();
  });

  it('carries the address into forgot password', async () => {
    await renderStep('PASSWORD');
    await press('go-forgot-password');
    expect(mockNavigate).toHaveBeenCalledWith('ForgotPassword', {
      recovery: expect.objectContaining({ channel: 'EMAIL' }),
    });
  });

  it('goes back to the box beneath it', async () => {
    mockStackRoutes = [{ name: 'Login' }, { name: 'Login' }];
    await renderStep('PASSWORD');
    await press('auth-chip-change');
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it.each([[[{ name: 'Signup' }, { name: 'Login' }]], [undefined]])(
    'replaces itself with the box when none is beneath (%j)',
    async (routes) => {
      mockStackRoutes = routes;
      await renderStep('PASSWORD');
      await press('auth-chip-change');
      expect(mockReplace).toHaveBeenCalledWith('Login');
      expect(mockGoBack).not.toHaveBeenCalled();
    },
  );
});

describe('LoginScreen — code', () => {
  it('sends a code as the step opens and signs in on the sixth digit', async () => {
    let answer: (value: ReturnType<typeof outcome>) => void = () => undefined;
    mockedOtpRequest.mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
    mockedOtpLogin.mockResolvedValue({ token: 'c', surveyCompleted: true });
    await renderStep('OTP', PHONE);
    expect(screen.getByTestId('title')).toHaveTextContent('Check WhatsApp');
    expect(screen.getByTestId('sending-code')).toBeTruthy();

    await act(async () => answer(outcome({ testCode: '654321' })));
    expect(screen.getByTestId('code-test')).toBeTruthy();
    expect(screen.getByText('OTP sent on WhatsApp')).toBeTruthy();
    expect(screen.getByText('Change number')).toBeTruthy();
    await type('field-otp', '654321');
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('c', true));
    expect(mockedOtpRequest).toHaveBeenCalledTimes(1);
  });

  it('says why a code was refused, and can send another', async () => {
    mockedOtpRequest.mockResolvedValue(outcome() as never);
    mockedOtpLogin.mockRejectedValue(new ApiError('That code is wrong'));
    await renderStep('OTP');
    expect(screen.getByTestId('title')).toHaveTextContent('Check your email');
    await type('field-otp', '111111');
    await waitFor(() =>
      expect(screen.getByTestId('code-error')).toHaveTextContent('That code is wrong'),
    );
    await press('code-resend');
    expect(mockedOtpRequest).toHaveBeenCalledTimes(2);
    await press('login-use-password');
    expect(mockReplace).toHaveBeenCalledWith('Login', { step: 'PASSWORD' });
    await press('login-change');
    expect(mockReplace).toHaveBeenCalledWith('Login');
  });

  it('shows the code box with the reason when the send itself failed', async () => {
    mockedOtpRequest.mockRejectedValue(new ApiError('Mail is down'));
    await renderStep('OTP');
    await waitFor(() => expect(screen.getByTestId('code-error')).toHaveTextContent('Mail is down'));
  });

  it('offers to create the account nobody holds', async () => {
    mockedOtpRequest.mockResolvedValue(outcome({ registered: false, sent: false }) as never);
    await renderStep('OTP');
    expect(screen.getByTestId('login-code-blocked')).toBeTruthy();
    await press('login-create-account');
    expect(mockNavigate).toHaveBeenCalledWith('Signup');
  });

  it('offers the password when the code could not be delivered', async () => {
    mockedOtpRequest.mockResolvedValue(outcome({ sent: false }) as never);
    await renderStep('OTP');
    expect(screen.queryByTestId('login-create-account')).toBeNull();
    await press('login-use-password');
    expect(mockReplace).toHaveBeenCalledWith('Login', { step: 'PASSWORD' });
  });
});
