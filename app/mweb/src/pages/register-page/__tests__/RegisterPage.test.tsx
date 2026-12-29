import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { TRUECALLER_SIGNUP_STATE_KEY, type SocialCredential } from '@duncit/utils';

import RegisterPage from '../RegisterPage';
import { opLink, type OpHandler } from '../../../__tests__/op-link';

const start = vi.hoisted(() => vi.fn());
vi.mock('../../../user-info/useStartSession', () => ({
  useStartSession: () => ({ start, starting: false }),
}));
vi.mock('../../../utils/dateFormat', () => ({ useMinSignupAge: () => 18 }));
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
  }) => {
    const press = (label: string, credential: SocialCredential) => (
      <button type="button" onClick={() => p.onCredential(credential)}>
        {label}
      </button>
    );
    return (
      <div data-testid="social-stub" data-loading={String(p.loading)}>
        {press('google', { provider: 'GOOGLE', idToken: 'g-token' })}
        {press('apple', { provider: 'APPLE', idToken: 'a-token', name: 'Riya Sharma' })}
        {press('apple-unnamed', { provider: 'APPLE', idToken: 'a-token' })}
        {press('apple-badname', { provider: 'APPLE', idToken: 'a-token', name: '42' })}
        <button type="button" onClick={() => p.onError('Apple sign-in failed')}>
          fail-social
        </button>
      </div>
    );
  },
}));

const EMAIL = 'riya@example.test';
const PHONE = '9876543210';
const USER = {
  user_id: 'u1',
  first_name: 'Riya',
  last_name: 'Sharma',
  email: EMAIL,
  roles: ['USER'],
  onboarding_survey_completed: false,
};
const POLICIES = [
  { id: 'p1', slug: 'terms', title: 'Terms', content: '<p>Terms body</p>' },
  { id: 'p2', slug: 'privacy', title: 'Privacy', content: '<p>Privacy body</p>' },
];
const consent = {
  age_confirmed: true,
  accepted_policy_ids: ['p1', 'p2'],
  accepted_policy_surface: 'MWEB',
  marketing_opt_in: false,
};

const session = (field: string) => () => ({ [field]: { token: 'tok-1', user: USER } });

function handlers(over: Record<string, OpHandler> = {}): Record<string, OpHandler> {
  return {
    SignupPolicies: () => ({ signupPolicies: POLICIES }),
    SignupContactAvailability: () => ({
      signupContactAvailability: { email_available: true, phone_available: true },
    }),
    Register: session('register'),
    SignupWithGoogle: session('signupWithGoogle'),
    SignupWithApple: session('signupWithApple'),
    SocialSignupStatus: () => ({ socialSignupStatus: { exists: false, email: EMAIL } }),
    RequestSignupWhatsAppOtp: () => ({
      requestSignupWhatsAppOtp: { ok: true, dev_otp: null, expires_at: null, resend_after_seconds: 0 },
    }),
    VerifySignupWhatsAppOtp: () => ({ verifySignupWhatsAppOtp: { ok: true, whatsapp_token: 'proof' } }),
    ApplyReferralOnSignup: () => ({ applyReferralCode: { code: 'DUN-7A2B3C', coins_per_referral: 10 } }),
    ...over,
  };
}

function Probe() {
  const location = useLocation();
  return (
    <>
      <output data-testid="location">{location.pathname}</output>
      <output data-testid="state">{JSON.stringify(location.state)}</output>
    </>
  );
}

function mount(over: Record<string, OpHandler> = {}, state?: unknown) {
  const ops = opLink(handlers(over));
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter initialEntries={[{ pathname: '/register', state }]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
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
const tick = () => fireEvent.click(screen.getByTestId('signup-consent'));
const submit = () => fireEvent.click(screen.getByTestId('signup-submit'));
const ready = () => waitFor(() => expect(screen.getByTestId('signup-submit')).toBeEnabled());

async function fill(identifier: string, password?: string) {
  await ready();
  type('field-name', 'Riya Sharma');
  type('field-identifier', identifier);
  if (password) type('field-password', password);
  tick();
  await ready();
}

beforeEach(() => {
  start.mockReset().mockResolvedValue(undefined);
  globalThis.history.replaceState(null, '', '/register');
});
afterEach(() => vi.restoreAllMocks());

describe('RegisterPage — the one screen', () => {
  it('asks a name and one box, then a password only for an address', async () => {
    mount();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Join Duncit');
    expect(screen.queryByTestId('field-password')).not.toBeInTheDocument();
    type('field-identifier', EMAIL);
    expect(screen.getByTestId('field-password')).toBeInTheDocument();
    expect(screen.getByText('At least 8 characters. No need to type it twice.')).toBeInTheDocument();
    expect(await screen.findByText('This email is free to use')).toBeInTheDocument();
    type('field-identifier', PHONE);
    expect(screen.queryByTestId('field-password')).not.toBeInTheDocument();
    expect(await screen.findByText('This number is free to use')).toBeInTheDocument();
    expect(screen.getByTestId('signup-submit')).toHaveTextContent('Send code on WhatsApp');
    expect(screen.getByTestId('go-login')).toHaveAttribute('href', '/login');
  });

  it('refuses a blank form, box by box', async () => {
    const ops = mount();
    await ready();
    submit();
    expect(await screen.findByTestId('name-message')).toHaveTextContent(/name/i);
    expect(screen.getByTestId('identifier-message')).toHaveTextContent('Enter your mobile number or email');
    expect(screen.getByText(/accept/i, { selector: '#consent-error' })).toBeInTheDocument();
    expect(ops.callsTo('Register')).toHaveLength(0);
  });

  it('asks eight characters of a password', async () => {
    mount();
    await fill(EMAIL, 'short');
    submit();
    expect(await screen.findByTestId('password-message')).toHaveTextContent('8 characters');
  });

  it('says a number is on WhatsApp, and holds the button while a contact is taken', async () => {
    mount({
      SignupContactAvailability: () => ({
        signupContactAvailability: { email_available: false, phone_available: false },
      }),
    });
    await ready();
    type('field-identifier', PHONE);
    expect(await screen.findByText(/This number is already registered/)).toBeInTheDocument();
    expect(screen.getByTestId('signup-submit')).toBeDisabled();
    fireEvent.submit(screen.getByTestId('register-form'));
    type('field-identifier', EMAIL);
    expect(await screen.findByText(/This email is already registered/)).toBeInTheDocument();
  });

  it('does not block when the availability ask itself fails', async () => {
    mount({
      SignupContactAvailability: () => {
        throw new Error('offline');
      },
    });
    await ready();
    type('field-identifier', PHONE);
    expect(await screen.findByText('We will send a code on WhatsApp')).toBeInTheDocument();
    await ready();
  });

  it('opens the policies from See all, one tap from each body', async () => {
    mount();
    await ready();
    fireEvent.click(screen.getByTestId('signup-see-policies'));
    const sheet = screen.getByTestId('policy-sheet');
    expect(sheet).toHaveTextContent('Duncit policies');
    expect(sheet).toHaveTextContent('zero tolerance');
    fireEvent.click(screen.getByRole('button', { name: 'Privacy' }));
    expect(screen.getByTestId('policy-acceptance-reader')).toContainHTML('<p>Privacy body</p>');
    fireEvent.click(screen.getByTestId('policy-body-close'));
    await waitFor(() => expect(screen.queryByTestId('policy-acceptance-reader')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('policy-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('policy-sheet')).not.toBeInTheDocument());
  });

  it('joins with nothing while the policies have not arrived', async () => {
    mount({
      SignupPolicies: () => {
        throw new Error('down');
      },
    });
    expect(screen.getByTestId('signup-submit')).toBeDisabled();
    fireEvent.click(screen.getByTestId('signup-see-policies'));
    expect(screen.getByTestId('policy-sheet-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('signup-error')).toHaveTextContent('Could not load the policies');
    expect(screen.getByTestId('signup-submit')).toBeDisabled();
    expect(screen.getByTestId('policy-sheet')).toHaveTextContent('Could not load the policies');
    fireEvent.submit(screen.getByTestId('register-form'));
  });
});

describe('RegisterPage — email', () => {
  it('creates the account with every listed policy and the referral code', async () => {
    const ops = mount();
    await fill(EMAIL, 'longenough');
    fireEvent.click(screen.getByTestId('signup-have-referral'));
    type('field-referralCode', 'dun-7a2b3c');
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(start).toHaveBeenCalledWith('tok-1');
    // The next screen is told which address is still to be verified.
    expect(screen.getByTestId('state')).toHaveTextContent(JSON.stringify({ welcome: { verifyEmail: EMAIL } }));
    expect(ops.callsTo('Register')[0]?.variables).toEqual({
      input: {
        ...consent,
        first_name: 'Riya',
        last_name: 'Sharma',
        email: EMAIL,
        password: 'longenough',
        referral_code: 'DUN-7A2B3C',
      },
    });
    expect(ops.callsTo('ApplyReferralOnSignup')).toHaveLength(0);
  });

  it('opens the referral box filled from a shared link', async () => {
    globalThis.history.replaceState(null, '', '/register?ref=DUN-7A2B3C');
    mount();
    expect(screen.getByTestId('field-referralCode')).toHaveValue('DUN-7A2B3C');
    expect(screen.queryByTestId('signup-have-referral')).not.toBeInTheDocument();
  });

  it('shows the refusal on the form, and what is being set up while the session opens', async () => {
    let calls = 0;
    let opened: () => void = () => undefined;
    start.mockImplementation(() => new Promise<void>((resolve) => (opened = resolve)));
    mount({
      Register: () => {
        calls += 1;
        if (calls === 1) throw new GraphQLError('Account already exists');
        return { register: { token: 'tok-1', user: USER } };
      },
    });
    await fill(EMAIL, 'longenough');
    submit();
    expect(await screen.findByTestId('signup-error')).toHaveTextContent('Account already exists');
    await ready();
    submit();
    expect(await screen.findByTestId('setting-up')).toHaveTextContent('Account created');
    opened();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
  });

  it('leaves a single-word name without a last name', async () => {
    const ops = mount();
    await ready();
    type('field-name', 'Asha');
    type('field-identifier', EMAIL);
    type('field-password', 'longenough');
    tick();
    await ready();
    submit();
    await waitFor(() => expect(ops.callsTo('Register')).toHaveLength(1));
    const [call] = ops.callsTo('Register');
    expect(call?.variables).toMatchObject({ input: { first_name: 'Asha' } });
    expect((call?.variables as { input: object }).input).not.toHaveProperty('last_name', expect.anything());
  });

  it('stays put when the server answers with no session', async () => {
    const ops = mount({ Register: () => ({ register: null }) });
    await fill(EMAIL, 'longenough');
    submit();
    await waitFor(() => expect(ops.callsTo('Register')).toHaveLength(1));
    expect(start).not.toHaveBeenCalled();
  });
});

describe('RegisterPage — number', () => {
  it('proves the number first, then creates the account with the proof', async () => {
    const ops = mount();
    await fill(PHONE);
    submit();
    await screen.findByTestId('otp-step');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Almost there');
    expect(ops.callsTo('Register')).toHaveLength(0);
    type('field-otp', '123456');
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('Register')[0]?.variables).toEqual({
      input: {
        ...consent,
        first_name: 'Riya',
        last_name: 'Sharma',
        phone_number: PHONE,
        phone_extension: '+91',
        whatsapp_is_mobile: true,
        whatsapp_token: 'proof',
      },
    });
    // Nothing to verify later: the number was proved before the account was made.
    expect(screen.getByTestId('state')).toHaveTextContent(JSON.stringify({ welcome: { verifyEmail: null } }));
  });

  it('keeps the answers when the number is edited, and shows the account refusal on the code', async () => {
    mount({
      Register: () => {
        throw new GraphQLError('This number already has an account');
      },
    });
    await fill(PHONE);
    submit();
    fireEvent.click(await screen.findByTestId('signup-edit-number'));
    expect(screen.getByTestId('field-name')).toHaveValue('Riya Sharma');
    expect(screen.getByTestId('field-identifier')).toHaveValue(PHONE);
    await ready();
    submit();
    await screen.findByTestId('otp-step');
    type('field-otp', '123456');
    expect(await screen.findByTestId('otp-error')).toHaveTextContent('already has an account');
  });

  it('skips the code for the number Truecaller proved, and sends no code', async () => {
    const ops = mount({}, {
      [TRUECALLER_SIGNUP_STATE_KEY]: {
        whatsapp_token: 'tc-proof',
        phone_extension: '+91',
        phone_number: PHONE,
        first_name: 'Riya',
        last_name: 'Sharma',
        email: '',
      },
    });
    expect(await screen.findByTestId('truecaller-verified')).toBeInTheDocument();
    expect(screen.getByTestId('field-name')).toHaveValue('Riya Sharma');
    expect(screen.getByTestId('field-identifier')).toHaveValue(PHONE);
    await ready();
    tick();
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('RequestSignupWhatsAppOtp')).toHaveLength(0);
    expect(ops.callsTo('Register')[0]?.variables).toMatchObject({ input: { whatsapp_token: 'tc-proof' } });
  });
});

describe('RegisterPage — Google and Apple', () => {
  const social = async (door: string) => {
    fireEvent.click(screen.getByText(door));
    await screen.findByTestId('social-signup-form');
    await ready();
  };

  it('asks a Google account for the tick alone — no name, no number', async () => {
    const ops = mount();
    await social('google');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Almost there');
    expect(screen.getByTestId('identity-chip')).toHaveTextContent(`${EMAIL} · Google`);
    expect(screen.queryByTestId('field-name')).not.toBeInTheDocument();
    expect(screen.queryByTestId('field-identifier')).not.toBeInTheDocument();
    submit();
    expect(await screen.findByText(/accept/i, { selector: '#consent-error' })).toBeInTheDocument();
    tick();
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('SignupWithGoogle')[0]?.variables).toEqual({
      input: { ...consent, id_token: 'g-token' },
    });
  });

  it('sends the name Apple shared without asking for it', async () => {
    const ops = mount();
    await social('apple');
    expect(screen.getByTestId('identity-chip')).toHaveTextContent(`${EMAIL} · Apple`);
    expect(screen.queryByTestId('field-name')).not.toBeInTheDocument();
    tick();
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('SignupWithApple')[0]?.variables).toEqual({
      input: { ...consent, id_token: 'a-token', first_name: 'Riya', last_name: 'Sharma' },
    });
  });

  it('asks the name when Apple shared none', async () => {
    const ops = mount();
    await social('apple-unnamed');
    tick();
    submit();
    expect(await screen.findByTestId('name-message')).toHaveTextContent(/name/i);
    expect(ops.callsTo('SignupWithApple')).toHaveLength(0);
    type('field-name', 'Asha');
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('SignupWithApple')[0]?.variables).toMatchObject({ input: { first_name: 'Asha' } });
  });

  it('shows the name Apple shared when it cannot be used, to be corrected', async () => {
    mount();
    await social('apple-badname');
    expect(screen.getByTestId('field-name')).toHaveValue('42');
  });

  it('applies the referral code once the account exists', async () => {
    const ops = mount();
    await social('google');
    fireEvent.click(screen.getByTestId('signup-have-referral'));
    type('field-referralCode', 'dun-7a2b3c');
    tick();
    submit();
    await waitFor(() => expect(here()).toBe('/signup-survey'));
    expect(ops.callsTo('ApplyReferralOnSignup')[0]?.variables).toEqual({ code: 'DUN-7A2B3C' });
  });

  it('hands a refused referral code to its own step to be corrected', async () => {
    globalThis.history.replaceState(null, '', '/register?ref=DUN-7A2B3C');
    mount({
      ApplyReferralOnSignup: () => {
        throw new GraphQLError('That code has expired');
      },
    });
    await social('google');
    tick();
    submit();
    await waitFor(() => expect(here()).toBe('/signup-referral'));
    expect(screen.getByTestId('state')).toHaveTextContent('DUN-7A2B3C');
  });

  it('shows why the account was refused, and Change goes back to the form', async () => {
    mount({
      SignupWithGoogle: () => {
        throw new GraphQLError('Accept every policy');
      },
    });
    await social('google');
    tick();
    submit();
    expect(await screen.findByTestId('signup-error')).toHaveTextContent('Accept every policy');
    fireEvent.click(screen.getByTestId('identity-change'));
    expect(screen.getByTestId('register-form')).toBeInTheDocument();
  });

  it('creates nothing while the policies have not arrived, and stays on an empty answer', async () => {
    mount({
      SignupPolicies: () => {
        throw new Error('down');
      },
    });
    fireEvent.click(screen.getByText('apple'));
    expect(await screen.findByTestId('signup-error')).toHaveTextContent('Could not load the policies');
    expect(screen.getByTestId('signup-submit')).toBeDisabled();
    fireEvent.submit(screen.getByTestId('social-signup-form'));
  });

  it('stays put when a provider signup answers with no session', async () => {
    const ops = mount({ SignupWithApple: () => ({ signupWithApple: null }) });
    await social('apple');
    tick();
    submit();
    await waitFor(() => expect(ops.callsTo('SignupWithApple')).toHaveLength(1));
    expect(start).not.toHaveBeenCalled();
  });

  it('offers log in to somebody already on Duncit, carrying the credential', async () => {
    mount({ SocialSignupStatus: () => ({ socialSignupStatus: { exists: true, email: EMAIL } }) });
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(await screen.findByTestId('social-account-exists-cancel'));
    await waitFor(() => expect(screen.queryByTestId('social-account-exists-login')).not.toBeInTheDocument());
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(await screen.findByTestId('social-account-exists-login'));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '{}').socialLogin).toEqual({
      idToken: 'g-token',
      email: EMAIL,
      provider: 'GOOGLE',
    });
  });

  it('says why the check failed, and passes a button failure up', async () => {
    let calls = 0;
    mount({
      SocialSignupStatus: () => {
        calls += 1;
        if (calls === 1) throw new GraphQLError('Google is unreachable');
        return { socialSignupStatus: null };
      },
    });
    fireEvent.click(screen.getByText('google'));
    fireEvent.click(screen.getByText('google'));
    expect(await screen.findByTestId('google-signup-error')).toHaveTextContent('unreachable');
    expect(calls).toBe(1);
    fireEvent.click(screen.getByText('google'));
    await waitFor(() => expect(screen.getByTestId('google-signup-error')).toHaveTextContent('Something went wrong'));
    fireEvent.click(screen.getByText('fail-social'));
    expect(screen.getByTestId('google-signup-error')).toHaveTextContent('Apple sign-in failed');
  });

  it('reads a carried credential with no provider as Google', async () => {
    const ops = mount({}, { googleSignup: { idToken: 'carried-google', email: EMAIL } });
    expect(await screen.findByTestId('social-signup-form')).toBeInTheDocument();
    expect(ops.callsTo('SocialSignupStatus')[0]?.variables).toEqual({
      input: { provider: 'GOOGLE', id_token: 'carried-google' },
    });
  });

  it('sends a single-word Apple name as the first name alone', async () => {
    const ops = mount();
    await social('apple-unnamed');
    type('field-name', 'Riya');
    tick();
    submit();
    await waitFor(() => expect(ops.callsTo('SignupWithApple')).toHaveLength(1));
    expect(ops.callsTo('SignupWithApple')[0]?.variables).toMatchObject({ input: { first_name: 'Riya' } });
  });

  it('opens the consent step for a credential carried from login, once', async () => {
    const ops = mount({}, { googleSignup: { idToken: 'carried', email: EMAIL, name: 'Riya', provider: 'APPLE' } });
    expect(await screen.findByTestId('social-signup-form')).toBeInTheDocument();
    expect(ops.callsTo('SocialSignupStatus')).toHaveLength(1);
    expect(ops.callsTo('SocialSignupStatus')[0]?.variables).toEqual({
      input: { provider: 'APPLE', id_token: 'carried' },
    });
  });
});
