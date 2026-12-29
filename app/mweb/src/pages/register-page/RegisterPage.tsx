import { useEffect } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';
import {
  claimGoogleSignupHandoff,
  createGoogleSignupClaims,
  readGoogleSignupHandoff,
  readReferralCode,
  TRUECALLER_COPY,
  truecallerSignupPrefill,
} from '@duncit/utils';
import { Alert, Link, Stack, Typography } from '@mui/material';
import AuthBackground from '../../components/AuthBackground';
import AuthHeading from '../../components/AuthHeading';
import AuthScreenFrame from '../../components/AuthScreenFrame';
import SettingUp from '../../components/SettingUp';
import IdentityChip from '../../components/auth-ui/IdentityChip';
import OrDivider from '../../components/auth-ui/OrDivider';
import { quickSignupDefaults, RegisterForm, type QuickSignupValues } from '../../forms/register';
import { SocialSignupForm } from '../../forms/social-signup';
import { useGoogleSignup } from '../../hooks/useGoogleSignup';
import { useTranslation } from '../../i18n/useTranslation';
import { useWithRedirect } from '../../utils/redirect';
import SocialSignupDoor from './SocialSignupDoor';
import VerifyWhatsappStep from './VerifyWhatsappStep';
import { useSignupFlow } from './useSignupFlow';
import { useTruecallerHandoff } from './useTruecallerHandoff';

/**
 * Which carried credential this tab has already opened the Google door with.
 *
 * Module scope on purpose: it has to outlive the page, because the replay it
 * guards against is a SECOND mount reading the same router state — a reload, or
 * a trip back to login and forward again. A ref would be reset by exactly the
 * event it exists to survive.
 */
const CLAIMS = createGoogleSignupClaims();

/**
 * Join Duncit on one screen. A number goes on to its WhatsApp code; Google and
 * Apple go on to the consent step. What each door does is `useSignupFlow`'s;
 * this file is the view. RN twin: app/mobile-app/src/screens/SignupScreen.
 */
export default function RegisterPage() {
  const { t } = useTranslation();
  const authLink = useWithRedirect();
  // A shared referral link carries its code in the URL; it travels with the signup.
  const linkedCode = readReferralCode(globalThis.location.search) ?? '';
  const flow = useSignupFlow();
  const google = useGoogleSignup(flow.socialFound);
  // A number Truecaller proved starts the form filled in, and skips the code.
  useTruecallerHandoff(flow.setTruecallerProof);
  const proof = flow.truecallerProof;

  let initialValues: QuickSignupValues = { ...quickSignupDefaults, referralCode: linkedCode };
  if (proof) {
    const prefill = truecallerSignupPrefill(proof);
    initialValues = {
      ...initialValues,
      name: prefill.name,
      identifier: prefill.phoneNumber,
      phoneExtension: prefill.phoneExtension,
    };
  }
  // Back from the code step: what they had answered, not a blank form.
  if (flow.typed) initialValues = flow.typed;

  /*
    Arrived from the login screen's "no Duncit account yet" invite, holding the
    credential Google had already returned. CLAIMED, not read: router state
    outlives the navigation that carried it, and the credential must be spent
    once.
  */
  const location = useLocation();
  const carried = readGoogleSignupHandoff(
    (location.state as { googleSignup?: unknown } | null)?.googleSignup,
  );
  const carriedToken = carried?.idToken ?? '';
  useEffect(() => {
    const claimed = claimGoogleSignupHandoff(CLAIMS, carried);
    if (claimed) {
      google.start({
        provider: claimed.provider ?? 'GOOGLE',
        idToken: claimed.idToken,
        name: claimed.name,
      }).catch(() => undefined);
    }
    // Keyed by the credential itself; the claim guards the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carriedToken]);

  const { screen } = flow;
  const title =
    screen.step === 'FORM' ? t('mweb.quickAuth.signupTitle') : t('mweb.quickAuth.almostThereTitle');

  return (
    <AuthBackground>
      <AuthScreenFrame>
        <Stack spacing={3} data-testid="signup-screen">
          <AuthHeading title={title} />

          {flow.settingUp && <SettingUp />}

          {!flow.settingUp && screen.step === 'CODE' && (
            <VerifyWhatsappStep
              extension={screen.extension}
              number={screen.number}
              creating={flow.creating}
              onVerified={(token) => {
                flow.createFromCode(screen.answers, token).catch(() => undefined);
              }}
              refusal={flow.error}
              onEdit={flow.backToForm}
            />
          )}

          {!flow.settingUp && screen.step === 'SOCIAL' && (
            <Stack spacing={2}>
              <IdentityChip
                value={`${screen.email} · ${t(screen.credential.provider === 'APPLE' ? 'mweb.auth.appleShort' : 'mweb.auth.googleShort')}`}
                onChange={flow.backToForm}
              />
              <SocialSignupForm
                provider={screen.credential.provider}
                providerName={screen.credential.name ?? ''}
                referralCode={linkedCode}
                busy={flow.creating}
                errorMessage={flow.error}
                onSubmit={(values, policyIds) => {
                  flow.submitSocial(screen.credential, values, policyIds).catch(() => undefined);
                }}
              />
            </Stack>
          )}

          {!flow.settingUp && screen.step === 'FORM' && (
            <Stack spacing={2.5}>
              {proof && (
                <Alert severity="success" data-testid="truecaller-verified">
                  {t(TRUECALLER_COPY.verified)}
                </Alert>
              )}
              <RegisterForm
                key={proof?.whatsapp_token ?? 'blank'}
                initialValues={initialValues}
                busy={flow.creating}
                errorMessage={flow.error}
                onSubmit={flow.submitForm}
              />
              <OrDivider />
              <SocialSignupDoor google={google} />
              <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
                {t('mweb.quickAuth.haveAccount')}{' '}
                <Link component={RouterLink} to={authLink('/login')} underline="always" data-testid="go-login">
                  {t('mweb.quickAuth.logIn')}
                </Link>
              </Typography>
            </Stack>
          )}
        </Stack>
      </AuthScreenFrame>
    </AuthBackground>
  );
}
