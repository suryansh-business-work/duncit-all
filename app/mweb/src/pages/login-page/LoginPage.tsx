import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import {
  claimGoogleSignupHandoff,
  createGoogleSignupClaims,
  readGoogleSignupHandoff,
  readRecoveryHandoff,
  type RecoveryHandoff,
} from '@duncit/utils';
import AuthBackground from '../../components/AuthBackground';
import IntroLink from '../../components/intro/IntroLink';
import { contactFromIdentifier } from '../../components/auth-ui/contact';
import { identifierDefaults, type IdentifierValues } from '../../forms/identifier';
import type { LoginPasswordValues } from '../../forms/login';
import { useWithRedirect } from '../../utils/redirect';
import { LOGIN } from './queries';
import { useFinishLogin } from './useFinishLogin';
import GoogleLinkConsentDialog from './GoogleLinkConsentDialog';
import GoogleSignupInviteDialog from './GoogleSignupInviteDialog';
import LoginCard, { type LoginStep } from './LoginCard';
import LoginIdentifierStep from './LoginIdentifierStep';
import LoginOtpStep from './LoginOtpStep';
import LoginPasswordStep from './LoginPasswordStep';
import { useSocialLogin } from './useSocialLogin';

/** Which carried credential this tab has already logged in with — module scope
 * so it outlives the remount it guards against (see RegisterPage's twin). */
const CLAIMS = createGoogleSignupClaims();

/** Where each part of the sign-in screen lives, so Back leaves a method for the options. */
const STEP_PATH: Record<LoginStep, string> = {
  CHOOSE: '/login',
  PASSWORD: '/login/with-password',
  OTP: '/login/with-otp',
};

const stepOf = (pathname: string): LoginStep =>
  (Object.keys(STEP_PATH) as LoginStep[]).find((step) => STEP_PATH[step] === pathname.replace(/\/$/, '')) ??
  'CHOOSE';

export default function LoginPage() {
  // Which part of the sign-in screen is showing comes from the URL: each step
  // pushes its path, so the browser's Back returns to the one box rather than
  // leaving the app. A `?redirect` rides along on every step.
  const location = useLocation();
  const navigate = useNavigate();
  const authLink = useWithRedirect();
  const step = stepOf(location.pathname);
  const state = location.state as { fromChooser?: boolean; contact?: unknown } | null;
  // The number or address travels in history state, so a reload keeps the step.
  const contact = readRecoveryHandoff(state?.contact);
  const [typed, setTyped] = useState<IdentifierValues>(identifierDefaults);
  const [loginMutation, { loading }] = useMutation<any>(LOGIN);
  const { finishLogin, starting } = useFinishLogin();
  // Google and Apple: one door, the same consent step and signup invite.
  const social = useSocialLogin(finishLogin);

  /** Open a method, or swap between the two without stacking history. */
  const openStep = (next: Exclude<LoginStep, 'CHOOSE'>, who: RecoveryHandoff) => {
    navigate(
      { pathname: STEP_PATH[next], search: location.search },
      { state: { ...state, fromChooser: true, contact: who }, replace: step !== 'CHOOSE' },
    );
  };
  // Back to the box: pop the step we pushed, so history keeps one /login; a
  // step opened any other way has nothing to pop, so it is replaced.
  const toChooser = () => {
    if (state?.fromChooser) {
      navigate(-1);
      return;
    }
    navigate({ pathname: STEP_PATH.CHOOSE, search: location.search }, { replace: true });
  };

  /*
    Arrived from signup's "you're already on Duncit — log in?", holding the
    credential the provider had already returned: spend it on the login here,
    where every answer it can get (session, link consent, two-factor) is handled.
    Claimed, so a reload or a back-and-forward cannot replay it.
  */
  const carried = readGoogleSignupHandoff(
    (location.state as { socialLogin?: unknown } | null)?.socialLogin,
  );
  const carriedToken = carried?.idToken ?? '';
  useEffect(() => {
    const claimed = claimGoogleSignupHandoff(CLAIMS, carried);
    if (claimed) {
      social.start({ provider: claimed.provider ?? 'GOOGLE', idToken: claimed.idToken }).catch(() => undefined);
    }
    // Keyed by the credential itself; the claim guards the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carriedToken]);

  // A step with nobody to sign in: an address typed straight into the bar.
  if (step !== 'CHOOSE' && !contact) {
    return <Navigate to={{ pathname: STEP_PATH.CHOOSE, search: location.search }} replace />;
  }

  const onIdentifier = (values: IdentifierValues) => {
    setTyped(values);
    const who = contactFromIdentifier(values.identifier, values.phoneExtension);
    // A number proves itself with a WhatsApp code; an address has a password.
    openStep(who.channel === 'PHONE' ? 'OTP' : 'PASSWORD', who);
  };

  const onPassword = async (who: RecoveryHandoff, { password }: LoginPasswordValues) => {
    /*
      Only the chosen channel travels. Sending a blank email alongside a phone
      number makes the server's per-channel validator argue with a box nobody
      filled in — the same reason recoveryLookup exists.
    */
    const input =
      who.channel === 'PHONE'
        ? {
            channel: 'PHONE' as const,
            phone_extension: who.draft.extension,
            phone_number: who.draft.number,
            password,
          }
        : { channel: 'EMAIL' as const, email: who.draft.email, password };
    const res = await loginMutation({ variables: { input } });
    const token = res.data?.login?.token;
    if (token) await finishLogin(token, res.data?.login?.user);
  };

  return (
    <AuthBackground>
      {step === 'CHOOSE' && <IntroLink />}
      <LoginCard step={step} contact={contact}>
        {step === 'CHOOSE' && (
          <LoginIdentifierStep
            initialValues={typed}
            onSubmit={onIdentifier}
            social={{
              loading: social.busy || starting,
              error: social.error,
              onCredential: (credential) => {
                social.start(credential).catch(() => undefined);
              },
              onError: social.setError,
            }}
          />
        )}
        {step === 'PASSWORD' && contact && (
          <LoginPasswordStep
            contact={contact}
            loading={loading || starting}
            onSubmit={(values) => onPassword(contact, values)}
            onUseCode={() => openStep('OTP', contact)}
            onForgotPassword={() => navigate(authLink('/forgot-password'), { state: { recovery: contact } })}
            onChangeContact={toChooser}
          />
        )}
        {step === 'OTP' && contact && (
          <LoginOtpStep
            contact={contact}
            onAuthed={finishLogin}
            onUsePassword={() => openStep('PASSWORD', contact)}
            onChangeContact={toChooser}
          />
        )}
      </LoginCard>

      <GoogleLinkConsentDialog
        open={!!social.consent}
        provider={social.consent?.credential.provider ?? 'GOOGLE'}
        email={social.consent?.email ?? ''}
        busy={social.linking}
        error={social.consentError}
        onAllow={() => {
          social.allowLink().catch(() => undefined);
        }}
        onDeny={social.denyLink}
      />

      <GoogleSignupInviteDialog
        open={!!social.invite}
        provider={social.invite?.provider ?? 'GOOGLE'}
        email={social.invite?.email ?? ''}
        onAccept={social.acceptInvite}
        onDismiss={social.dismissInvite}
      />
    </AuthBackground>
  );
}
