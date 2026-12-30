import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { radii } from '@duncit/auth-tokens';
import { BUTTON_SIZES } from '@duncit/buttons';
import { TRUECALLER_SIGNUP_STATE_KEY } from '@duncit/utils';

import GoogleSignInButton from '../GoogleSignInButton';
import SocialRoundButtons from '../SocialRoundButtons';
import { TruecallerWebError } from '../truecaller/useTruecallerWeb';

const google = vi.hoisted(() => ({
  clientId: 'client-1',
  props: {} as Record<string, unknown>,
}));
const apple = vi.hoisted(() => ({ servicesId: '', redirectUri: '' }));
const truecaller = vi.hoisted(() => ({ available: false, busy: false, run: vi.fn() }));
const finishLogin = vi.hoisted(() => vi.fn());

vi.mock('@react-oauth/google', () => ({
  useGoogleOAuth: () => ({ clientId: google.clientId }),
  GoogleLogin: (props: { onSuccess: (r: { credential?: string }) => void; onError: () => void }) => {
    google.props = props;
    return (
      <div>
        <button type="button" onClick={() => props.onSuccess({ credential: 'g-token' })}>
          google ok
        </button>
        <button type="button" onClick={() => props.onSuccess({})}>
          google empty
        </button>
        <button type="button" onClick={() => props.onError()}>
          google closed
        </button>
      </div>
    );
  },
}));
vi.mock('../apple-sign-in', () => ({
  useAppleWebConfig: () => apple,
  AppleSignInButton: ({ label, onCredential }: { label: string; onCredential: (c: unknown) => void }) => (
    <button type="button" onClick={() => onCredential({ provider: 'APPLE', idToken: 'a-token' })}>
      {label}
    </button>
  ),
}));
vi.mock('../truecaller/useTruecallerWeb', async (actual) => ({
  ...(await actual<typeof import('../truecaller/useTruecallerWeb')>()),
  useTruecallerWeb: () => truecaller,
}));
vi.mock('../../pages/login-page/useFinishLogin', () => ({
  useFinishLogin: () => ({ finishLogin, starting: false }),
}));

function Where() {
  const location = useLocation();
  return <div data-testid="where">{`${location.pathname} ${JSON.stringify(location.state)}`}</div>;
}

function mount(intent: 'SIGN_IN' | 'SIGN_UP' = 'SIGN_IN', mode: 'light' | 'dark' = 'light', loading = false) {
  const onCredential = vi.fn();
  const onError = vi.fn();
  render(
    <ThemeProvider theme={createTheme({ palette: { mode } })}>
      <MemoryRouter initialEntries={['/login']}>
        <SocialRoundButtons intent={intent} loading={loading} onCredential={onCredential} onError={onError} />
        <Where />
      </MemoryRouter>
    </ThemeProvider>,
  );
  return { onCredential, onError };
}

const press = () => fireEvent.click(screen.getByTestId('truecaller-auth-button'));

afterEach(() => {
  google.clientId = 'client-1';
  apple.servicesId = '';
  apple.redirectUri = '';
  truecaller.available = false;
  truecaller.busy = false;
  truecaller.run.mockReset();
  finishLogin.mockReset();
});

describe('SocialRoundButtons', () => {
  it('shows only Google, square and logo-only, until the others are configured', () => {
    const { onCredential } = mount();
    expect(google.props).toMatchObject({ type: 'icon', shape: 'square', theme: 'outline', text: 'signin_with' });
    expect(screen.getByTestId('google-icon-frame')).toHaveStyle({ width: `${BUTTON_SIZES.lg.height}px` });
    expect(screen.queryByTestId('truecaller-auth-button')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('google empty'));
    fireEvent.click(screen.getByText('google closed'));
    expect(onCredential).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('google ok'));
    expect(onCredential).toHaveBeenCalledWith({ provider: 'GOOGLE', idToken: 'g-token' });
  });

  it('words the doors for signup, and adds Apple once Tech has set it up', () => {
    apple.servicesId = 'com.duncit.web';
    apple.redirectUri = 'https://duncit.test/auth/apple';
    const { onCredential } = mount('SIGN_UP', 'dark', true);
    expect(google.props).toMatchObject({ theme: 'filled_black', text: 'signup_with' });
    expect(screen.getByTestId('google-signin-loading')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Sign up with Apple'));
    expect(onCredential).toHaveBeenCalledWith({ provider: 'APPLE', idToken: 'a-token' });
  });

  it('names Apple for signing in, and says when Google is not configured', () => {
    apple.servicesId = 'com.duncit.web';
    apple.redirectUri = 'https://duncit.test/auth/apple';
    google.clientId = '';
    mount();
    expect(screen.getByTestId('google-signin-fallback')).toBeInTheDocument();
    expect(screen.getByText('Sign in with Apple')).toBeInTheDocument();
  });
});

describe('GoogleSignInButton — labelled', () => {
  it('keeps Google’s own pill when it is not one of the row', () => {
    render(<GoogleSignInButton onCredential={vi.fn()} />);
    expect(google.props).toMatchObject({ type: 'standard', shape: 'pill' });
    expect(screen.queryByTestId('google-icon-frame')).not.toBeInTheDocument();
  });
});

describe('Truecaller cell', () => {
  it('is a square named button that signs a known number straight in', async () => {
    truecaller.available = true;
    truecaller.run.mockResolvedValue({ status: 'SIGNED_IN', auth: { token: 't', user: {} }, signup: null });
    mount();
    const button = screen.getByTestId('truecaller-auth-button');
    expect(button).toHaveStyle({ borderRadius: `${radii.sm}px`, width: `${BUTTON_SIZES.lg.height}px` });
    expect(button).toHaveAccessibleName();
    press();
    await waitFor(() => expect(finishLogin).toHaveBeenCalledWith('t', {}));
  });

  it('opens signup with the proof of a number nobody has, and ignores an empty answer', async () => {
    truecaller.available = true;
    truecaller.run.mockResolvedValueOnce({ status: 'SIGNUP_REQUIRED', auth: null, signup: null });
    mount('SIGN_UP');
    press();
    await waitFor(() => expect(truecaller.run).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('where')).toHaveTextContent('/login');
    truecaller.run.mockResolvedValueOnce({ status: 'SIGNUP_REQUIRED', auth: null, signup: { proof: 'p' } });
    press();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/register'));
    expect(screen.getByTestId('where')).toHaveTextContent(TRUECALLER_SIGNUP_STATE_KEY);
  });

  it('says why a run failed, in words for each reason', async () => {
    truecaller.available = true;
    truecaller.run.mockRejectedValueOnce(new TruecallerWebError('DECLINED'));
    truecaller.run.mockRejectedValueOnce(new Error('server said no'));
    const { onError } = mount();
    press();
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    press();
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(2));
    expect(onError.mock.calls[0]?.[0]).not.toBe(onError.mock.calls[1]?.[0]);
    expect(onError.mock.calls[1]?.[0]).toContain('server said no');
  });

  it('waits, with a spinner, while a run is in flight', () => {
    truecaller.available = true;
    truecaller.busy = true;
    mount();
    const button = screen.getByTestId('truecaller-auth-button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});
