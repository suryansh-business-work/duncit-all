import { useEffect, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import {
  claimGoogleSignupHandoff,
  createGoogleSignupClaims,
  readGoogleSignupHandoff,
} from '@duncit/utils';

import { AuthScaffold } from '@/components/AuthScaffold';
import { GoogleLinkConsentModal } from '@/components/GoogleLinkConsentModal';
import { GoogleSignupInviteModal } from '@/components/GoogleSignupInviteModal';
import { LegalLinks } from '@/components/LegalLinks';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import type { ContactLookup } from '@/services/auth.service';
import { useLoginDraftStore } from '@/stores/login-draft.store';
import { CodeStep } from './CodeStep';
import { IdentifierStep } from './IdentifierStep';
import { IntroLink } from './IntroLink';
import { PasswordStep } from './PasswordStep';
import { useSocialLogin } from './useSocialLogin';

/** Which part of the sign-in screen is showing. */
type LoginStep = 'CHOOSE' | 'PASSWORD' | 'OTP';

/** Which carried credential this app run has already logged in with — module
 * scope so it outlives the remount it guards against (see SignupScreen's twin). */
const CLAIMS = createGoogleSignupClaims();

export function LoginScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [error, setError] = useState<string | null>(null);
  const route = useRoute<RouteProp<RootStackParamList, 'Login'>>();
  const contact = useLoginDraftStore((s) => s.contact);
  const setContact = useLoginDraftStore((s) => s.setContact);
  /*
    The chosen method is its own stack entry (/login/with-otp), so the back
    button returns to the one box instead of offering to leave the app. A method
    step with nothing typed behind it (a link) is the one box.
  */
  const step: LoginStep = (contact && route.params?.step) || 'CHOOSE';

  const backToBox = () => {
    const routes = navigation.getState()?.routes ?? [];
    if (routes.at(-2)?.name === 'Login') navigation.goBack();
    else navigation.replace('Login');
  };
  // Password and code are two answers to the same step, so swapping replaces it.
  const swapTo = (next: 'PASSWORD' | 'OTP') => navigation.replace('Login', { step: next });
  const openSignup = () => navigation.navigate('Signup');
  // The studio apps share this screen but have no slider to open.
  const hasIntro = navigation.getState()?.routeNames.includes('Intro');

  const handleContact = (next: ContactLookup, isNew: boolean) => {
    setError(null);
    setContact(next);
    if (isNew) {
      openSignup();
      return;
    }
    navigation.push('Login', { step: next.channel === 'EMAIL' ? 'PASSWORD' : 'OTP' });
  };

  // Google and Apple: one door, the same consent step and signup invite.
  const social = useSocialLogin(setError);

  /*
    Arrived from signup's "you're already on Duncit — log in?", holding the
    credential the provider had already returned: spend it on the login here,
    where every answer it can get is handled. Claimed once per credential.
  */
  const carried = readGoogleSignupHandoff(route.params?.socialLogin);
  const carriedToken = carried?.idToken ?? '';
  useEffect(() => {
    const claimed = claimGoogleSignupHandoff(CLAIMS, carried);
    if (claimed) {
      social.start({ provider: claimed.provider ?? 'GOOGLE', idToken: claimed.idToken });
    }
    // Keyed by the credential itself; the claim guards the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carriedToken]);

  // Decided above the JSX (S3358): a code step names where the code went.
  let title = t('mweb.quickAuth.welcomeTitle');
  if (step === 'OTP') {
    title =
      contact?.channel === 'EMAIL'
        ? t('mweb.quickAuth.emailCodeTitle')
        : t('mweb.quickAuth.whatsappCodeTitle');
  }

  return (
    <YStack flex={1}>
      {step === 'CHOOSE' && hasIntro ? (
        <IntroLink onPress={() => navigation.navigate('Intro')} />
      ) : null}
      <AuthScaffold
        testID="login-screen"
        title={title}
        subtitle={step === 'CHOOSE' ? t('mweb.quickAuth.welcomeSubtitle') : undefined}
      >
        {step === 'CHOOSE' ? (
          <IdentifierStep
            socialLoading={social.busy}
            onSocialCredential={(credential) => {
              social.start(credential);
            }}
            onSocialError={setError}
            onContact={handleContact}
            onSignup={openSignup}
          />
        ) : null}
        {step === 'PASSWORD' && contact ? (
          <PasswordStep
            contact={contact}
            onChange={backToBox}
            onUseCode={() => swapTo('OTP')}
            onForgotPassword={(recovery) => navigation.navigate('ForgotPassword', { recovery })}
          />
        ) : null}
        {step === 'OTP' && contact ? (
          <CodeStep
            contact={contact}
            onChange={backToBox}
            onUsePassword={() => swapTo('PASSWORD')}
            onSignup={openSignup}
          />
        ) : null}

        {step === 'CHOOSE' && error ? (
          <Text
            testID="login-error"
            role="alert"
            aria-live="polite"
            fontSize={14}
            color="$danger"
            textAlign="center"
          >
            {error}
          </Text>
        ) : null}
        {step === 'CHOOSE' ? <LegalLinks prefix={t('mweb.auth.legalSignIn')} /> : null}

        <GoogleLinkConsentModal
          open={!!social.consent}
          provider={social.consent?.credential.provider ?? 'GOOGLE'}
          email={social.consent?.email ?? ''}
          busy={social.linking}
          error={social.consentError}
          onAllow={() => {
            social.allowLink();
          }}
          onDeny={social.denyLink}
        />
        <GoogleSignupInviteModal
          open={!!social.invite}
          provider={social.invite?.provider ?? 'GOOGLE'}
          email={social.invite?.email ?? ''}
          onAccept={social.acceptInvite}
          onDismiss={social.dismissInvite}
        />
      </AuthScaffold>
    </YStack>
  );
}
