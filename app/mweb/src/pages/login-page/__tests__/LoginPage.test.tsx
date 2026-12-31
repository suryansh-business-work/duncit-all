import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import type { SocialCredential } from '@duncit/utils';

import LoginPage from '../LoginPage';
import { opLink, type OpHandler } from '../../../__tests__/op-link';

const start = vi.hoisted(() => vi.fn());
vi.mock('../../../user-info/useStartSession', () => ({
  useStartSession: () => ({ start, starting: false }),
}));
vi.mock('../../../components/AuthBackground', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../../components/AuthPodBanner', () => ({ default: () => null }));
// Google and Apple have their own suites; here only what the page does with a credential.
vi.mock('../../../components/SocialRoundButtons', () => ({
  default: (p: {
    loading: boolean;
    onCredential: (credential: SocialCredential) => void;
    onError: (message: string) => void;
  }) => (
    <div data-testid="social-stub" data-loading={String(p.loading)}>
      <button type="button" onClick={() => p.onCredential({ provider: 'GOOGLE', idToken: 'g-token' })}>
        google
      </button>
      <button type="button" onClick={() => p.onCredential({ provider: 'APPLE', idToken: 'a-token', name: 'Riya' })}>
        apple
      </button>
      <button type="button" onClick={() => p.onError('Apple sign-in failed')}>
        fail-social
      </button>
    </div>
  ),
}));

const EMAIL = 'riya@example.test';
const PHONE = '9876543210';
const USER = {
  user_id: 'u1',
  first_name: 'Riya',
  email: EMAIL,
  roles: ['USER'],
  onboarding_survey_completed: true,
};
const session = (field: string) => () => ({ [field]: { token: 'tok-1', user: USER } });
const fail =
  (message: string, extensions?: Record<string, unknown>): OpHandler =>
  () => {
    throw new GraphQLError(message, { extensions });
  };
const codeSent = (over: Record<string, unknown> = {}) => () => ({
  requestLoginOtp: {
    ok: true,
    registered: true,
    channel: 'EMAIL',
    expires_at: new Date(Date.now() + 300_000).toISOString(),
    resend_after_seconds: 0,
    expires_in_minutes: 5,
    sent: true,
    test_code: null,
    ...over,
  },
});

/** Where the router ended up, and the way back. */
function Probe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{`${location.pathname}${location.search}`}</output>
      <output data-testid="state">{JSON.stringify(location.state)}</output>
      <button type="button" onClick={() => navigate(-1)}>
        browser-back
      </button>
    </>
  );
}

function mount(handlers: Record<string, OpHandler> = {}, entry: string | { pathname: string; state?: unknown } = '/login') {
  const ops = opLink(handlers);
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/with-password" element={<LoginPage />} />
          <Route path="/login/with-otp" element={<LoginPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </MockedProvider>,
  );
  return ops;
}

const here = () => screen.getByTestId('location').textContent;
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

async function identify(value: string) {
  type('field-identifier', value);
  fireEvent.click(screen.getByTestId('identifier-submit'));
}

async function enterPassword(value = 'longenough') {
  type('field-password', value);
  fireEvent.click(screen.getByTestId('login-submit'));
}

beforeEach(() => {
  start.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('__APP_VERSION__', '9.9.9');
});
afterEach(() => vi.unstubAllGlobals());

describe('LoginPage — the one box', () => {
  it('greets, offers signup with the redirect kept, and shows the legal line and version', () => {
    mount({}, '/login?redirect=%2Fpods%2F42');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome back');
    expect(screen.getByText('Your next plan is waiting.')).toBeInTheDocument();
    expect(screen.getByTestId('go-signup').getAttribute('href')).toContain('redirect=%2Fpods%2F42');
    expect(screen.getByTestId('legal-links')).toHaveTextContent('By continuing,');
    expect(screen.getByText(/9\.9\.9/)).toBeInTheDocument();
  });

  it('offers the intro slides on the first step only, keeping the redirect', () => {
    mount({}, '/login?redirect=%2Fpods%2F42');
    fireEvent.click(screen.getByTestId('login-intro'));
    expect(here()).toBe('/login?redirect=%2Fpods%2F42');
    expect(screen.getByTestId('state')).toHaveTextContent('{"intro":true}');
  });

  it('refuses an empty box, then an unusable address, without leaving', async () => {
    mount();
    fireEvent.click(screen.getByTestId('identifier-submit'));
    expect(await screen.findByTestId('identifier-error')).toHaveTextContent('Enter your mobile number or email');
    type('field-identifier', 'riya@');
    await waitFor(() => expect(screen.getByTestId('identifier-error')).toHaveTextContent('valid'));
    expect(screen.getByTestId('field-identifier')).toHaveAttribute('aria-describedby', 'identifier-error');
    expect(here()).toBe('/login');
  });

  it('shows the dial code once a number is being typed', () => {
    mount();
    expect(screen.queryByTestId('phoneExtension')).not.toBeInTheDocument();
    type('field-identifier', '98');
    expect(screen.getByTestId('phoneExtension-trigger')).toHaveValue('+91');
  });

  it('sends a typed address to the password step, and Change brings it back to the box', async () => {
    mount();
    await identify(EMAIL);
    await waitFor(() => expect(here()).toBe('/login/with-password'));
    expect(screen.getByTestId('identity-chip')).toHaveTextContent(EMAIL);
    fireEvent.click(screen.getByTestId('identity-change'));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(screen.getByTestId('field-identifier')).toHaveValue(EMAIL);
  });

  it('returns to the box when a step is opened with nobody to sign in', async () => {
    mount({}, '/login/with-password');
    await waitFor(() => expect(here()).toBe('/login'));
    expect(screen.getByTestId('identifier-form')).toBeInTheDocument();
  });

  it('replaces the step with the box when it was not pushed from there', async () => {
    mount({}, {
      pathname: '/login/with-password',
      state: { contact: { channel: 'EMAIL', draft: { email: EMAIL, extension: '+91', number: '' } } },
    });
    fireEvent.click(screen.getByTestId('identity-change'));
    await waitFor(() => expect(here()).toBe('/login'));
  });
});

describe('LoginPage — password', () => {
  it('signs in with the address and password, and lands where the person was headed', async () => {
    const ops = mount({ Login: session('login') }, '/login?redirect=%2Fpods%2F42');
    await identify(`  ${EMAIL.toUpperCase()} `);
    await screen.findByTestId('login-form');
    await enterPassword();
    await waitFor(() => expect(here()).toBe('/pods/42'));
    expect(start).toHaveBeenCalledWith('tok-1');
    expect(ops.callsTo('Login')[0]?.variables).toEqual({
      input: { channel: 'EMAIL', email: EMAIL, password: 'longenough' },
    });
  });

  it('asks for eight characters before spending a try', async () => {
    const ops = mount({ Login: session('login') });
    await identify(EMAIL);
    await screen.findByTestId('login-form');
    await enterPassword('short');
    expect(await screen.findByTestId('password-error')).toHaveTextContent('8 characters');
    expect(ops.callsTo('Login')).toHaveLength(0);
  });

  it('says a wrong password plainly and offers a code instead', async () => {
    const ops = mount({
      Login: fail('Invalid email or password', { code: 'UNAUTHENTICATED' }),
      RequestLoginOtp: codeSent(),
    });
    await identify(EMAIL);
    await screen.findByTestId('login-form');
    await enterPassword();
    expect(await screen.findByTestId('password-error')).toHaveTextContent('That password does not match');
    const useCode = screen.getByTestId('login-use-code');
    expect(useCode).toHaveTextContent('Email me a code');
    fireEvent.click(useCode);
    await waitFor(() => expect(here()).toBe('/login/with-otp'));
    await screen.findByTestId('otp-step');
    expect(ops.callsTo('RequestLoginOtp')[0]?.variables).toEqual({
      input: { channel: 'EMAIL', email: EMAIL },
    });
  });

  it('shows any other refusal in the server’s words, and keeps the code as a link', async () => {
    mount({ Login: fail('Account is not active', { code: 'FORBIDDEN' }) });
    await identify(EMAIL);
    await screen.findByTestId('login-form');
    await enterPassword();
    expect(await screen.findByTestId('password-error')).toHaveTextContent('Account is not active');
    expect(screen.getByTestId('login-use-code')).toHaveTextContent('Email me a code instead');
  });

  it('starts no session when the server answers with none', async () => {
    const ops = mount({ Login: () => ({ login: null }) });
    await identify(EMAIL);
    await screen.findByTestId('login-form');
    await enterPassword();
    await waitFor(() => expect(ops.callsTo('Login')).toHaveLength(1));
    expect(start).not.toHaveBeenCalled();
  });

  it('carries the address into recovery from "Forgot password?"', async () => {
    mount();
    await identify(EMAIL);
    fireEvent.click(await screen.findByTestId('go-forgot-password'));
    await waitFor(() => expect(here()).toBe('/forgot-password'));
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '{}').recovery).toEqual({
      channel: 'EMAIL',
      draft: { email: EMAIL, extension: '+91', number: '' },
    });
  });
});

describe('LoginPage — code', () => {
  it('sends one code even when React runs the effect twice', async () => {
    const ops = opLink({ RequestLoginOtp: codeSent() });
    render(
      <StrictMode>
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
          <MemoryRouter
            initialEntries={[
              {
                pathname: '/login/with-otp',
                state: {
                  contact: {
                    channel: 'PHONE',
                    draft: { email: '', extension: '+91', number: PHONE },
                  },
                },
              },
            ]}
          >
            <LoginPage />
          </MemoryRouter>
        </MockedProvider>
      </StrictMode>,
    );
    await screen.findByTestId('otp-step');
    expect(ops.callsTo('RequestLoginOtp')).toHaveLength(1);
  });

  it('sends a WhatsApp code to a number and signs in on the sixth digit', async () => {
    const ops = mount({ RequestLoginOtp: codeSent({ test_code: '111111' }), LoginWithOtp: session('loginWithOtp') });
    await identify(PHONE);
    await waitFor(() => expect(here()).toBe('/login/with-otp'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Check WhatsApp');
    expect(await screen.findByTestId('otp-test-code')).toHaveTextContent('111111');
    expect(screen.getByText(`We sent a 6 digit code to +91 ${PHONE}. It logs you in as soon as you type it.`)).toBeInTheDocument();
    expect(screen.getByTestId('otp-change')).toHaveTextContent('Change number');
    type('field-otp', '123456');
    await waitFor(() => expect(start).toHaveBeenCalledWith('tok-1'));
    expect(ops.callsTo('LoginWithOtp')[0]?.variables).toEqual({
      input: { channel: 'PHONE', phone_extension: '+91', phone_number: PHONE, otp: '123456' },
    });
  });

  it('says why a code was refused, and starts no session on an empty answer', async () => {
    let calls = 0;
    mount({
      RequestLoginOtp: codeSent(),
      LoginWithOtp: () => {
        calls += 1;
        if (calls === 1) throw new GraphQLError('Incorrect code');
        return { loginWithOtp: null };
      },
    });
    await identify(PHONE);
    await screen.findByTestId('otp-step');
    type('field-otp', '000000');
    expect(await screen.findByTestId('otp-error')).toHaveTextContent('Incorrect code');
    type('field-otp', '00000');
    type('field-otp', '000001');
    await waitFor(() => expect(calls).toBe(2));
    expect(start).not.toHaveBeenCalled();
  });

  it('sends another code on request', async () => {
    const ops = mount({ RequestLoginOtp: codeSent() });
    await identify(PHONE);
    await screen.findByTestId('otp-step');
    fireEvent.click(screen.getByTestId('otp-resend'));
    await waitFor(() => expect(ops.callsTo('RequestLoginOtp')).toHaveLength(2));
  });

  it('offers signup when no account has the number', async () => {
    mount({ RequestLoginOtp: codeSent({ registered: false }) });
    await identify(PHONE);
    expect(await screen.findByTestId('otp-login-error')).toHaveTextContent(/account/i);
    fireEvent.click(screen.getByTestId('otp-create-account'));
    await waitFor(() => expect(here()).toBe('/register'));
  });

  it('retries a code that could not be delivered or sent', async () => {
    let calls = 0;
    mount({
      RequestLoginOtp: () => {
        calls += 1;
        if (calls === 1) return codeSent({ sent: false })();
        if (calls === 2) throw new GraphQLError('Mail server is down');
        return codeSent()();
      },
    });
    await identify(PHONE);
    expect(await screen.findByTestId('otp-login-error')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('otp-retry'));
    await waitFor(() => expect(screen.getByTestId('otp-login-error')).toHaveTextContent('Mail server is down'));
    fireEvent.click(screen.getByTestId('otp-retry'));
    expect(await screen.findByTestId('otp-step')).toBeInTheDocument();
  });

  it('reads an older server’s bare answer as a sent code, and a blank one as no account', async () => {
    let calls = 0;
    mount({
      RequestLoginOtp: () => {
        calls += 1;
        if (calls === 1) return { requestLoginOtp: null };
        return codeSent({ sent: null, expires_in_minutes: null })();
      },
    });
    await identify(PHONE);
    expect(await screen.findByTestId('otp-create-account')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('otp-change'));
    await waitFor(() => expect(here()).toBe('/login'));
    await identify(PHONE);
    expect(await screen.findByTestId('otp-step')).toBeInTheDocument();
  });

  it('lets a number sign in with its password instead, or go back for a code', async () => {
    const ops = mount({ RequestLoginOtp: codeSent(), Login: session('login') });
    await identify(PHONE);
    fireEvent.click(await screen.findByTestId('otp-use-password'));
    await waitFor(() => expect(here()).toBe('/login/with-password'));
    expect(screen.getByTestId('login-use-code')).toHaveTextContent('Send code on WhatsApp');
    await enterPassword();
    await waitFor(() => expect(start).toHaveBeenCalledWith('tok-1'));
    expect(ops.callsTo('Login')[0]?.variables).toEqual({
      input: { channel: 'PHONE', phone_extension: '+91', phone_number: PHONE, password: 'longenough' },
    });
  });

  it('names a refused number’s code button, and words the email code step', async () => {
    mount({ Login: fail('Invalid email or password', { code: 'UNAUTHENTICATED' }), RequestLoginOtp: codeSent() });
    await identify(PHONE);
    fireEvent.click(await screen.findByTestId('otp-use-password'));
    await screen.findByTestId('login-form');
    await enterPassword();
    await screen.findByText('That password does not match. Try again or use a code.');
    expect(screen.getByTestId('login-use-code')).toHaveTextContent('Send code on WhatsApp');
    fireEvent.click(screen.getByTestId('identity-change'));
    await waitFor(() => expect(here()).toBe('/login'));
    await identify(EMAIL);
    fireEvent.click(await screen.findByTestId('login-use-code'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Check your email');
    expect(screen.getByTestId('sending-code')).toHaveTextContent(`To ${EMAIL} by email`);
    await screen.findByTestId('otp-step');
    expect(screen.getByTestId('otp-change')).toHaveTextContent('Change');
    fireEvent.click(screen.getByText('browser-back'));
    await waitFor(() => expect(here()).toBe('/login'));
  });
});

describe('LoginPage — Google and Apple', () => {
  it('signs in with a provider credential, once, however often it is pressed', async () => {
    const ops = mount({ LoginWithGoogle: session('loginWithGoogle') });
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(screen.getByText('google'));
    await waitFor(() => expect(start).toHaveBeenCalledWith('tok-1'));
    expect(ops.callsTo('LoginWithGoogle')).toHaveLength(1);
  });

  it('invites a new Google account to sign up, carrying the credential', async () => {
    mount({ LoginWithGoogle: fail('No account', { code: 'GOOGLE_ACCOUNT_NOT_FOUND', email: EMAIL }) });
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(await screen.findByTestId('google-signup-accept'));
    await waitFor(() => expect(here()).toBe('/register'));
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '{}').googleSignup).toMatchObject({
      idToken: 'g-token',
      email: EMAIL,
      provider: 'GOOGLE',
    });
  });

  it('closes the invite without leaving', async () => {
    mount({ LoginWithApple: fail('No account', { code: 'APPLE_ACCOUNT_NOT_FOUND' }) });
    fireEvent.click(screen.getByText('apple'));
    fireEvent.click(await screen.findByTestId('google-signup-dismiss'));
    await waitFor(() => expect(screen.queryByTestId('google-signup-accept')).not.toBeInTheDocument());
    expect(here()).toBe('/login');
  });

  it('links a provider to an existing account on consent, keeping the dialog on a refusal', async () => {
    let calls = 0;
    mount({
      LoginWithApple: fail('Sign in with email', { code: 'EMAIL_LOGIN_REQUIRED', email: EMAIL }),
      LinkAppleAccount: () => {
        calls += 1;
        if (calls === 1) throw new GraphQLError('Account is not active');
        if (calls === 2) return { linkAppleAccount: null };
        return { linkAppleAccount: { token: 'tok-1', user: USER } };
      },
    });
    fireEvent.click(screen.getByText('apple'));
    const allow = await screen.findByTestId('google-link-allow');
    fireEvent.click(allow);
    expect(await screen.findByText('Account is not active')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('google-link-allow'));
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() => expect(screen.getByTestId('google-link-allow')).toBeEnabled());
    fireEvent.click(screen.getByTestId('google-link-allow'));
    await waitFor(() => expect(start).toHaveBeenCalledWith('tok-1'));
  });

  it('says what happened when linking is denied, and passes a button failure up', async () => {
    mount({ LoginWithGoogle: fail('Sign in with email', { code: 'EMAIL_LOGIN_REQUIRED' }) });
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(await screen.findByTestId('google-link-deny'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Google/);
    fireEvent.click(screen.getByText('fail-social'));
    expect(screen.getByRole('alert')).toHaveTextContent('Apple sign-in failed');
  });

  it('shows any other refusal, and links a Google account too', async () => {
    let first = true;
    const ops = mount({
      LoginWithGoogle: () => {
        if (first) {
          first = false;
          throw new GraphQLError('Account is not active');
        }
        throw new GraphQLError('Sign in with email', { extensions: { code: 'EMAIL_LOGIN_REQUIRED' } });
      },
      LinkGoogleAccount: session('linkGoogleAccount'),
    });
    fireEvent.click(screen.getByText('google'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Account is not active');
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(await screen.findByTestId('google-link-allow'));
    await waitFor(() => expect(start).toHaveBeenCalledWith('tok-1'));
    expect(ops.callsTo('LinkGoogleAccount')[0]?.variables).toEqual({ input: { id_token: 'g-token' } });
  });

  it('spends a credential carried from signup, once', async () => {
    const ops = mount(
      { LoginWithGoogle: () => ({ loginWithGoogle: null }) },
      { pathname: '/login', state: { socialLogin: { idToken: 'carried-token', email: EMAIL } } },
    );
    await waitFor(() => expect(ops.callsTo('LoginWithGoogle')).toHaveLength(1));
    expect(start).not.toHaveBeenCalled();
  });
});
