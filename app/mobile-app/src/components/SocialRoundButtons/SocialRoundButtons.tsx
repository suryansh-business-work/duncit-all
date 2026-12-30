import { XStack } from 'tamagui';
import type { SocialCredential } from '@duncit/utils';

import { AppleAuthButton, useAppleConfigured } from '@/components/AppleAuthButton';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';
import { TruecallerCell } from '@/components/TruecallerButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** Which door: the buttons' accessible names follow it. */
  intent: 'SIGN_IN' | 'SIGN_UP';
  /** True while a credential is being spent — every button waits. */
  loading?: boolean;
  onCredential: (credential: SocialCredential) => void;
  onError: (message: string) => void;
}

/**
 * Google, Apple and Truecaller as one row of icon-only buttons that share the
 * width, each named for a screen reader — login and signup share it so the two
 * doors cannot drift apart. Apple and Truecaller are absent until Tech has
 * configured them (Truecaller also needs a build that carries its SDK).
 * mWeb twin: app/mweb/src/components/SocialRoundButtons.tsx.
 */
export function SocialRoundButtons({ intent, loading, onCredential, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const appleReady = useAppleConfigured();
  const signUp = intent === 'SIGN_UP';

  return (
    <XStack testID="social-round-buttons" gap={12}>
      <GoogleAuthButton
        variant="icon"
        label={signUp ? t('mweb.auth.googleContinue') : t('mweb.login.googleSignIn')}
        loading={loading}
        onIdToken={(idToken) => onCredential({ provider: 'GOOGLE', idToken })}
        onError={onError}
      />
      {appleReady ? (
        <AppleAuthButton
          variant="icon"
          label={signUp ? t('mweb.auth.appleSignUp') : t('mweb.auth.appleSignIn')}
          loading={loading}
          onCredential={onCredential}
          onError={onError}
        />
      ) : null}
      <TruecallerCell intent={intent} loading={loading} onError={onError} />
    </XStack>
  );
}
