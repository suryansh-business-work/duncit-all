import type { ReactNode } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { SignupScreen } from '@/screens/SignupScreen';
import {
  isContactFree,
  register,
  requestSignupWhatsAppOtp,
  signupWithApple,
  signupWithGoogle,
  socialSignupStatus,
  verifySignupWhatsAppOtp,
} from '@/services/auth.service';
import { graphqlRequest } from '@/services/graphql.client';
import { useLoginDraftStore } from '@/stores/login-draft.store';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockRouteParams: Record<string, unknown> | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, setParams: mockSetParams }),
  useRoute: () => ({ params: mockRouteParams }),
}));

const mockAuthenticate = jest.fn();
jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: { authenticate: jest.Mock }) => unknown) =>
    selector({ authenticate: mockAuthenticate }),
}));

jest.mock('@/services/auth.service');
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/usePolicies', () => ({
  useSignupPolicies: () => ({
    policies: [{ id: 'p1', title: 'Terms', content: '<p>Be kind</p>' }],
    loaded: true,
    error: null,
  }),
}));
jest.mock('@/hooks/useAppSettings', () => ({ useAppSettings: () => ({ minSignupAge: 18 }) }));
jest.mock('@/components/AuthScaffold', () => ({
  AuthScaffold: ({
    children,
    testID,
    title,
  }: {
    children: ReactNode;
    testID?: string;
    title: string;
  }) => {
    const { Text, View } = jest.requireActual('react-native');
    return (
      <View testID={testID}>
        <Text testID="title">{title}</Text>
        {children}
      </View>
    );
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
        <Text
          testID="apple-btn"
          onPress={() => onCredential({ provider: 'APPLE', idToken: 'aptok', name: '' })}
        >
          a
        </Text>
        <Text testID="social-error" onPress={() => onError('No Google here')}>
          e
        </Text>
      </>
    );
  },
}));

const mockedRegister = jest.mocked(register);
const mockedSendCode = jest.mocked(requestSignupWhatsAppOtp);
const mockedVerify = jest.mocked(verifySignupWhatsAppOtp);
const mockedGoogle = jest.mocked(signupWithGoogle);
const mockedApple = jest.mocked(signupWithApple);
const mockedStatus = jest.mocked(socialSignupStatus);
const mockedFree = jest.mocked(isContactFree);
const mockedRequest = jest.mocked(graphqlRequest);

const CODE_ANSWER = { answer: { expires_at: null, resend_after_seconds: 0 }, testCode: '123456' };
const SESSION = { token: 't', surveyCompleted: false };

const type = async (field: string, value: string) => {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(field), value);
  });
};
const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

/** Name, contact (and password for an address), then the tick and submit. */
async function join(identifier: string, password?: string) {
  await type('field-name', 'Riya Sharma');
  await type('field-identifier', identifier);
  if (password) await type('field-password', password);
  await press('signup-consent');
  await press('signup-submit');
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = undefined;
  useLoginDraftStore.getState().setContact(null);
  useSignupWelcomeStore.getState().clear();
  mockedFree.mockResolvedValue(true);
  mockedStatus.mockResolvedValue({ exists: false, email: 'a@b.com' });
  mockedSendCode.mockResolvedValue(CODE_ANSWER);
});

describe('SignupScreen — joining with an email address', () => {
  it('creates the account with the password and every policy, then asks to verify', async () => {
    mockedRegister.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);
    await join('riya@duncit.com', 'long-password');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', false, false));
    expect(mockedRegister).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Riya Sharma',
        email: 'riya@duncit.com',
        phoneNumber: '',
        password: 'long-password',
        acceptedPolicyIds: ['p1'],
        ageConfirmed: true,
        dob: '',
      }),
      null,
    );
    expect(useSignupWelcomeStore.getState().verifyEmail).toBe('riya@duncit.com');
  });

  it('stays on the form with the refusal when the account cannot be made', async () => {
    mockedRegister.mockRejectedValue(new Error('email taken'));
    renderWithProviders(<SignupScreen />);
    await join('riya@duncit.com', 'long-password');

    await waitFor(() =>
      expect(screen.getByTestId('signup-error')).toHaveTextContent('email taken'),
    );
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(useSignupWelcomeStore.getState().justJoined).toBe(false);
  });

  it('asks nothing of the server until the tick is made', async () => {
    renderWithProviders(<SignupScreen />);
    await type('field-name', 'Riya Sharma');
    await type('field-identifier', 'riya@duncit.com');
    await type('field-password', 'long-password');
    await press('signup-submit');

    expect(screen.getByTestId('signup-consent-error')).toBeOnTheScreen();
    expect(mockedRegister).not.toHaveBeenCalled();
  });
});

describe('SignupScreen — a referral code on the form', () => {
  it('goes with the account as it is created', async () => {
    mockedRegister.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);
    await press('signup-have-referral');
    await type('field-referralCode', 'DUN-1A2B3C');
    await join('riya@duncit.com', 'long-password');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalled());
    expect(mockedRegister).toHaveBeenCalledWith(
      expect.objectContaining({ referralCode: 'DUN-1A2B3C' }),
      null,
    );
    expect(screen.queryByTestId('signup-have-referral')).toBeNull();
  });
});

describe('SignupScreen — joining with a WhatsApp number', () => {
  it('sends the code first, and creates the account only once the number is proven', async () => {
    mockedVerify.mockResolvedValue('wa-tok');
    mockedRegister.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);
    await join('9845012345');

    expect(screen.getByTestId('title')).toHaveTextContent('Almost there');
    expect(mockedSendCode).toHaveBeenCalledWith('+91', '9845012345');
    expect(mockedRegister).not.toHaveBeenCalled();
    expect(screen.getByTestId('code-test')).toHaveTextContent(/123456/);

    await type('field-otp', '123456');
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', false, false));
    expect(mockedVerify).toHaveBeenCalledWith('+91', '9845012345', '123456');
    expect(mockedRegister).toHaveBeenCalledWith(
      expect.objectContaining({ email: '', phoneNumber: '9845012345', password: '' }),
      'wa-tok',
    );
    // A number has no address to verify.
    expect(useSignupWelcomeStore.getState().verifyEmail).toBeNull();
  });

  it('shows where the code is going while it is on its way', async () => {
    mockedSendCode.mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<SignupScreen />);
    await join('9845012345');

    expect(screen.getByTestId('sending-code')).toHaveTextContent(/\+91 9845012345/);
  });

  it('shows why a code could not be sent and sends another on request', async () => {
    mockedSendCode.mockRejectedValueOnce(new Error('WhatsApp is down'));
    renderWithProviders(<SignupScreen />);
    await join('9845012345');
    expect(screen.getByTestId('code-error')).toHaveTextContent('WhatsApp is down');

    await press('code-resend');
    expect(mockedSendCode).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('code-error')).toBeNull();
  });

  it('keeps the code step with the refusal of a wrong code, and of the account', async () => {
    mockedVerify.mockRejectedValueOnce(new Error('wrong code')).mockResolvedValue('wa-tok');
    mockedRegister.mockRejectedValue(new Error('number taken'));
    renderWithProviders(<SignupScreen />);
    await join('9845012345');

    await type('field-otp', '111111');
    await waitFor(() => expect(screen.getByTestId('code-error')).toHaveTextContent('wrong code'));
    await type('field-otp', '');
    await type('field-otp', '222222');
    await waitFor(() => expect(screen.getByTestId('code-error')).toHaveTextContent('number taken'));
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('goes back to the form as it was left, to change the number', async () => {
    renderWithProviders(<SignupScreen />);
    await press('signup-have-referral');
    await type('field-referralCode', 'DUN-1A2B3C');
    await join('9845012345');
    await press('signup-edit-number');

    expect(screen.getByTestId('title')).toHaveTextContent('Join Duncit');
    expect(screen.getByTestId('field-name').props.value).toBe('Riya Sharma');
    expect(screen.getByTestId('field-identifier').props.value).toBe('9845012345');
    expect(screen.getByTestId('field-referralCode').props.value).toBe('DUN-1A2B3C');
    expect(screen.getByTestId('signup-consent').props['aria-checked']).toBe(true);
  });
});

describe('SignupScreen — what it opens with', () => {
  it('prefills the address the sign-in box was given', () => {
    useLoginDraftStore.getState().setContact({
      channel: 'EMAIL',
      email: 'riya@duncit.com',
      phoneExtension: '+91',
      phoneNumber: '',
    });
    renderWithProviders(<SignupScreen />);
    expect(screen.getByTestId('field-identifier').props.value).toBe('riya@duncit.com');
  });

  it('prefills the number the sign-in box was given', () => {
    useLoginDraftStore.getState().setContact({
      channel: 'PHONE',
      email: '',
      phoneExtension: '+91',
      phoneNumber: '9845012345',
    });
    renderWithProviders(<SignupScreen />);
    expect(screen.getByTestId('field-identifier').props.value).toBe('9845012345');
  });

  it('spends a Truecaller proof in place of the code for the very same number', async () => {
    mockRouteParams = {
      truecallerSignup: {
        whatsapp_token: 'tc-tok',
        phone_extension: '+91',
        phone_number: '9845012345',
        first_name: 'Riya',
        last_name: 'Sharma',
      },
    };
    mockedRegister.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);

    expect(screen.getByTestId('truecaller-verified')).toBeOnTheScreen();
    expect(screen.getByTestId('field-identifier').props.value).toBe('9845012345');
    await press('signup-consent');
    await press('signup-submit');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalled());
    expect(mockedSendCode).not.toHaveBeenCalled();
    expect(mockedRegister).toHaveBeenCalledWith(expect.anything(), 'tc-tok');
    expect(mockSetParams).toHaveBeenCalledWith({ truecallerSignup: undefined });
  });
});

describe('SignupScreen — Google and Apple', () => {
  it('asks Google for nothing but the tick, then creates the account', async () => {
    mockedGoogle.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);
    await press('google-btn');

    expect(screen.getByTestId('auth-chip')).toHaveTextContent(/a@b.com · Google/);
    expect(screen.queryByTestId('field-name')).toBeNull();
    expect(screen.queryByTestId('field-identifier')).toBeNull();
    await press('signup-consent');
    await press('social-signup-submit');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', false, false));
    expect(mockedGoogle).toHaveBeenCalledWith('idtok', ['p1'], null, {
      dob: '',
      ageConfirmed: true,
    });
    expect(mockedRequest).not.toHaveBeenCalled();
  });

  it('asks a nameless Apple account for a name and sends what was typed', async () => {
    mockedApple.mockResolvedValue(SESSION);
    renderWithProviders(<SignupScreen />);
    await press('apple-btn');
    await type('field-name', 'Riya Sharma');
    await press('signup-consent');
    await press('social-signup-submit');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalled());
    expect(mockedApple).toHaveBeenCalledWith('aptok', 'Riya Sharma', ['p1'], null, {
      dob: '',
      ageConfirmed: true,
    });
  });

  it('applies a typed referral code once the account exists', async () => {
    mockedGoogle.mockResolvedValue(SESSION);
    mockedRequest.mockResolvedValue({} as never);
    renderWithProviders(<SignupScreen />);
    await press('google-btn');
    await press('signup-have-referral');
    await type('field-referralCode', 'dun-1a2b3c');
    await press('signup-consent');
    await press('social-signup-submit');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', false, false));
    expect(mockedRequest).toHaveBeenCalledWith(
      expect.anything(),
      { code: 'DUN-1A2B3C' },
      { auth: true },
    );
  });

  it('asks for the code again on the next step when it did not apply', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn');
    mockedGoogle.mockResolvedValue(SESSION);
    mockedRequest.mockRejectedValue(new Error('no such code'));
    renderWithProviders(<SignupScreen />);
    await press('google-btn');
    await press('signup-have-referral');
    await type('field-referralCode', 'dun-1a2b3c');
    await press('signup-consent');
    await press('social-signup-submit');

    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledWith('t', false, true));
    expect(warn).toHaveBeenCalledWith('useQuickSignup', 'applyReferral', {
      error: expect.any(Error),
    });
    warn.mockRestore();
  });

  it('shows a Google refusal on the consent step, and lets the person start again', async () => {
    mockedGoogle.mockRejectedValue(new Error('google down'));
    renderWithProviders(<SignupScreen />);
    await press('google-btn');
    await press('signup-consent');
    await press('social-signup-submit');

    await waitFor(() =>
      expect(screen.getByTestId('signup-error')).toHaveTextContent('google down'),
    );
    await press('auth-chip-change');
    expect(screen.getByTestId('signup-submit')).toBeOnTheScreen();
    expect(screen.queryByTestId('signup-error')).toBeNull();
  });

  it('shows what a provider button reports on the form', async () => {
    renderWithProviders(<SignupScreen />);
    await press('social-error');
    expect(screen.getByTestId('signup-error')).toHaveTextContent('No Google here');
  });

  it('offers log-in instead, and asks nothing more, when the person is already on Duncit', async () => {
    mockedStatus.mockResolvedValue({ exists: true, email: 'riya@duncit.com' });
    renderWithProviders(<SignupScreen />);
    await press('google-btn');

    expect(screen.getByTestId('social-account-exists')).toBeOnTheScreen();
    expect(screen.queryByTestId('social-signup-submit')).toBeNull();
    await press('social-account-exists-login');
    expect(mockNavigate).toHaveBeenCalledWith('Login', {
      socialLogin: { idToken: 'idtok', email: 'riya@duncit.com', provider: 'GOOGLE' },
    });
    expect(mockedGoogle).not.toHaveBeenCalled();
  });

  it('says so, and opens nothing, when the existing-account check fails', async () => {
    mockedStatus.mockRejectedValue(new Error('offline'));
    renderWithProviders(<SignupScreen />);
    await press('google-btn');

    expect(screen.getByTestId('signup-error')).toHaveTextContent('offline');
    expect(screen.queryByTestId('social-signup-submit')).toBeNull();
  });

  it('opens the consent step for a credential carried from the login screen', async () => {
    mockRouteParams = { googleSignup: { idToken: 'carried-token', email: 'a@b.com' } };
    renderWithProviders(<SignupScreen />);

    await waitFor(() => expect(screen.getByTestId('social-signup-submit')).toBeOnTheScreen());
    expect(mockedStatus).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'GOOGLE', idToken: 'carried-token' }),
    );
  });

  it('opens the policies behind "See all", ticking nothing', async () => {
    renderWithProviders(<SignupScreen />);
    await press('signup-see-all');
    expect(screen.getByTestId('policy-list-sheet')).toBeOnTheScreen();
    await press('policy-row-p1');
    expect(screen.getByTestId('policy-list-reader')).toHaveTextContent('Be kind');
    await press('policy-list-close');

    expect(screen.queryByTestId('policy-list-sheet')).toBeNull();
    expect(screen.getByTestId('signup-consent').props['aria-checked']).toBe(false);
  });

  it('asks for a password only for an address, and hides it behind the eye', async () => {
    renderWithProviders(<SignupScreen />);
    await type('field-identifier', '9845012345');
    expect(screen.queryByTestId('field-password')).toBeNull();
    expect(screen.getByTestId('identifier-hint')).toHaveTextContent(
      'We will send a code on WhatsApp',
    );

    await type('field-identifier', 'riya@duncit.com');
    expect(screen.getByTestId('field-password').props.secureTextEntry).toBe(true);
    await press('toggle-password');
    expect(screen.getByTestId('field-password').props.secureTextEntry).toBe(false);
  });

  it('ticks a number nobody holds, and still says a code is coming', async () => {
    renderWithProviders(<SignupScreen />);
    await type('field-identifier', '9845012345');

    await waitFor(() => expect(mockedFree).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('signup-submit').props['aria-disabled']).toBeFalsy(),
    );
    expect(screen.getByTestId('identifier-hint')).toHaveTextContent(
      'We will send a code on WhatsApp',
    );
  });

  it('says a new address is free to use', async () => {
    renderWithProviders(<SignupScreen />);
    await type('field-identifier', 'riya@duncit.com');

    await waitFor(() =>
      expect(screen.getByTestId('identifier-hint')).toHaveTextContent('This email is free to use'),
    );
  });

  it('will not submit a number or address somebody already holds', async () => {
    mockedFree.mockResolvedValue(false);
    renderWithProviders(<SignupScreen />);
    await type('field-identifier', 'riya@duncit.com');

    await waitFor(() => expect(screen.getByTestId('identifier-error')).toBeOnTheScreen());
    expect(screen.getByTestId('signup-submit').props['aria-disabled']).toBe(true);
  });

  it('navigates to login', async () => {
    renderWithProviders(<SignupScreen />);
    await press('go-login');
    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });
});
