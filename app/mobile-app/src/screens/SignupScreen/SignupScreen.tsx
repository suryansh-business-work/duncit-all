import { useEffect } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack } from 'tamagui';
import {
  claimGoogleSignupHandoff,
  createGoogleSignupClaims,
  readGoogleSignupHandoff,
  type SocialCredential,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AuthDivider } from '@/components/AuthDivider';
import { AuthScaffold } from '@/components/AuthScaffold';
import { GoogleSignupInviteModal } from '@/components/GoogleSignupInviteModal';
import { SocialRoundButtons } from '@/components/SocialRoundButtons';
import { SignupForm, SocialSignupForm } from '@/forms/signup';
import { useSignupWords } from '@/hooks/useSignupWords';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { SignupCodeStep } from './SignupCodeStep';
import { TruecallerVerifiedNote } from './TruecallerVerifiedNote';
import { useExistingAccountCheck } from './useExistingAccountCheck';
import { useQuickSignup } from './useQuickSignup';
import { useTruecallerHandoff } from './useTruecallerHandoff';

/**
 * Which carried credential this app run has already opened the Google door
 * with.
 *
 * Module scope on purpose: it has to outlive the screen, because the replay it
 * guards against is a SECOND mount reading the same navigation param — going
 * back to login and forward again. A ref would be reset by exactly the event it
 * exists to survive.
 */
const CLAIMS = createGoogleSignupClaims();

export function SignupScreen() {
  const { t } = useTranslation();
  const words = useSignupWords();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const flow = useQuickSignup();
  const { view } = flow;
  useTruecallerHandoff(flow.setTruecallerProof);
  const existingAccount = useExistingAccountCheck(flow.setError);

  // Somebody already on Duncit is asked "log in instead?" and goes no further.
  const handleCredential = (credential: SocialCredential) => {
    flow.setError(null);
    existingAccount.check(credential, (email) => flow.openSocial(credential, email));
  };

  /*
    Arrived from the login screen's "no Duncit account yet" invite, holding the
    credential the provider had already returned. CLAIMED, not read: a param
    outlives the remount that re-reads it, and the claim answers once.
  */
  const route = useRoute<RouteProp<RootStackParamList, 'Signup'>>();
  const carried = readGoogleSignupHandoff(route.params?.googleSignup);
  const carriedToken = carried?.idToken ?? '';
  useEffect(() => {
    const claimed = claimGoogleSignupHandoff(CLAIMS, carried);
    if (claimed) {
      handleCredential({
        provider: claimed.provider ?? 'GOOGLE',
        idToken: claimed.idToken,
        name: claimed.name,
      });
    }
    // Keyed by the credential itself; the claim guards the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carriedToken]);

  const onForm = view.kind === 'FORM';

  return (
    <AuthScaffold
      testID="signup-screen"
      title={onForm ? words.title : t('mweb.quickAuth.almostThereTitle')}
      subtitle={onForm ? words.note : undefined}
    >
      {view.kind === 'CODE' ? (
        <SignupCodeStep
          contact={view.contact}
          creating={flow.busy}
          refusal={flow.error}
          onVerified={(token) => {
            flow.createFromForm(view.values, view.contact, token);
          }}
          onEdit={flow.backToForm}
        />
      ) : null}
      {view.kind === 'SOCIAL' ? (
        <SocialSignupForm
          provider={view.credential.provider}
          email={view.email}
          providedName={view.credential.name}
          ready={flow.ready}
          busy={flow.busy}
          errorMessage={flow.error}
          onChange={flow.backToForm}
          onSubmit={(values) => {
            flow.submitSocial(view.credential, values);
          }}
        />
      ) : null}
      {onForm ? (
        <>
          <TruecallerVerifiedNote visible={!!flow.truecallerProof} />
          <SignupForm
            key={flow.truecallerProof?.whatsapp_token ?? 'blank'}
            initialValues={flow.initialValues}
            ready={flow.ready}
            busy={flow.busy}
            errorMessage={flow.error}
            onSubmit={(values) => {
              flow.submitForm(values);
            }}
          />
          <AuthDivider />
          <SocialRoundButtons
            intent="SIGN_UP"
            loading={flow.busy || existingAccount.checking}
            onCredential={handleCredential}
            onError={flow.setError}
          />
        </>
      ) : null}
      <XStack justifyContent="center" alignItems="center" gap={4}>
        <Text fontSize={14} color="$muted">
          {t('mweb.quickAuth.haveAccount')}
        </Text>
        <Text
          pressStyle={PRESS_STYLE.inline}
          testID="go-login"
          role="link"
          paddingVertical={12}
          fontSize={14}
          fontWeight="700"
          color="$accent"
          onPress={() => navigation.navigate('Login')}
        >
          {t('mweb.quickAuth.logIn')}
        </Text>
      </XStack>
      <GoogleSignupInviteModal
        open={!!existingAccount.existing}
        prompt="EXISTS"
        provider={existingAccount.existing?.credential.provider ?? 'GOOGLE'}
        email={existingAccount.existing?.email ?? ''}
        onAccept={existingAccount.logIn}
        onDismiss={existingAccount.dismiss}
      />
    </AuthScaffold>
  );
}
