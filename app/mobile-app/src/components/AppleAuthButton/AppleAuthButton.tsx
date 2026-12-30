import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { Spinner, Text, XStack } from 'tamagui';
import { auth, radii } from '@duncit/auth-tokens';
import { BUTTON_SIZES, PRESS_STYLE } from '@duncit/buttons-native';
import type { SocialCredential } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useConfigStore } from '@/stores/config.store';
import { appleRouteForPlatform, signInWithApple } from './appleSignIn';

// The web build's auth session finishes in a popup that loads the app — this
// hands its URL back to the page that opened it.
WebBrowser.maybeCompleteAuthSession();

/** The logo-only button's mark: `socialIconRatio` of its height, so it reads at a glance. */
const ICON_ONLY_SIZE = Math.round(BUTTON_SIZES.lg.height * auth.fit.socialIconRatio);

export interface AppleAuthButtonProps {
  /** Sign in on the login screen, sign up on signup. */
  label: string;
  /** The parent's half of the wait: it is still spending the id_token. */
  loading?: boolean;
  onCredential: (credential: SocialCredential) => void;
  onError: (message: string) => void;
  /** Apple's labelled pill (default), or a logo-only button sharing a row of providers. */
  variant?: 'pill' | 'icon';
}

/** Whether Tech holds what this platform needs to offer Apple at all. */
export function useAppleConfigured(): boolean {
  const bundleId = useConfigStore((s) => s.appleBundleId);
  const servicesId = useConfigStore((s) => s.appleServicesId);
  const relayUrl = useConfigStore((s) => s.appleRelayUrl);
  return appleRouteForPlatform() === 'NATIVE' ? !!bundleId : !!servicesId && !!relayUrl;
}

/**
 * Sign in with Apple — Apple's black pill (white on a dark theme) with its
 * logo, per Apple's button guidelines, beside Google's. The same button on
 * every platform; how it signs in underneath is `signInWithApple`'s.
 *
 * Renders nothing until the Tech portal holds what this platform needs — the
 * App ID on iOS, the Services ID and relay on Android and web. Backing out of
 * Apple is a cancel and says nothing. mWeb twin:
 * app/mweb/src/components/apple-sign-in/AppleSignInButton.tsx.
 */
export function AppleAuthButton({
  label,
  loading,
  onCredential,
  onError,
  variant = 'pill',
}: Readonly<AppleAuthButtonProps>) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const configured = useAppleConfigured();
  const servicesId = useConfigStore((s) => s.appleServicesId);
  const relayUrl = useConfigStore((s) => s.appleRelayUrl);
  const [prompting, setPrompting] = useState(false);

  if (!configured) return null;

  const busy = prompting || loading === true;
  const iconOnly = variant === 'icon';
  const text = busy ? t('mweb.auth.appleConnecting') : label;

  const press = () => {
    if (busy) return;
    setPrompting(true);
    signInWithApple({ servicesId, relayUrl })
      .then((credential) => {
        if (credential) onCredential(credential);
      })
      .catch(() => onError(t('mweb.auth.appleFailed')))
      .finally(() => setPrompting(false));
  };

  return (
    <XStack
      testID="apple-auth-button"
      role="button"
      aria-disabled={busy}
      aria-busy={busy}
      // The logo-only button has no visible words, so it is named for a reader.
      aria-label={iconOnly ? text : undefined}
      tabIndex={0}
      disabled={busy}
      onPress={press}
      alignItems="center"
      justifyContent="center"
      gap={12}
      flex={iconOnly ? 1 : undefined}
      width={iconOnly ? undefined : '100%'}
      height={BUTTON_SIZES.lg.height}
      borderRadius={iconOnly ? radii.lg : BUTTON_SIZES.lg.borderRadius}
      // Apple's own contrast: the theme's ink as the fill, its ground as the
      // label — black on a light theme, white on a dark one.
      backgroundColor="$color"
      opacity={busy ? 0.6 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      {busy ? (
        <Spinner testID="apple-auth-spinner" color="$background" />
      ) : (
        <Ionicons
          name="logo-apple"
          size={iconOnly ? ICON_ONLY_SIZE : BUTTON_SIZES.lg.iconSize}
          color={colors.background}
        />
      )}
      {iconOnly ? null : (
        <Text fontSize={16} fontWeight="600" color="$background">
          {text}
        </Text>
      )}
    </XStack>
  );
}
