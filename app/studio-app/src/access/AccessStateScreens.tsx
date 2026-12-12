import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useLogout } from '@/hooks/useLogout';
import { useMe } from '@/hooks/useMe';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { currentStudio } from '@studio/variant/currentStudio';

import { AccessMessage } from './AccessMessage';
import { useRecheckStudioAccess } from './StudioAccessContext';

/** Sign out — every gate state offers it, so nobody is stuck on a wrong account. */
function SignOutButton({ variant }: Readonly<{ variant: 'outline' | 'ghost' }>) {
  const { t } = useStudioCopy();
  const logout = useLogout();
  return (
    <DuncitButton
      testID="studio-gate-sign-out"
      label={t('studioApp.gate.signOut')}
      variant={variant}
      tone="neutral"
      onPress={() => fireAndForget(logout())}
    />
  );
}

/** While the account (and, for Venue Studio, its venues) loads. */
export function CheckingAccessScreen() {
  const { t } = useStudioCopy();
  return (
    <AccessMessage
      testID="studio-gate-checking"
      icon={currentStudio().icon}
      title={t('studioApp.gate.checking')}
    >
      <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
    </AccessMessage>
  );
}

/** The account could not be read: say so, and offer to try again. */
export function AccessErrorScreen() {
  const { t } = useStudioCopy();
  const recheck = useRecheckStudioAccess();
  return (
    <AccessMessage
      testID="studio-gate-error"
      icon="cloud-off"
      title={t('studioApp.gate.errorTitle')}
      body={t('studioApp.gate.errorBody')}
      alert
    >
      <DuncitButton
        testID="studio-gate-retry"
        label={t('studioApp.gate.retry')}
        onPress={recheck}
      />
      <SignOutButton variant="ghost" />
    </AccessMessage>
  );
}

/**
 * Signed in, but the account does not hold this studio: say who the app is
 * for and open the member app's own way to apply (register a venue, become a
 * host or a club admin, partner with Duncit). Coming back here looks again,
 * so an approval opens the studio straight away. The first focus is skipped:
 * the gate has only just looked.
 */
export function NoAccessScreen() {
  const { t } = useStudioCopy();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  const recheck = useRecheckStudioAccess();
  const studio = currentStudio();
  const me = useMe().data?.me;
  const name = me?.full_name || me?.username;
  const returned = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (returned.current) recheck();
      returned.current = true;
    }, [recheck]),
  );

  return (
    <AccessMessage
      testID="studio-gate-no-access"
      icon={studio.icon}
      title={t(studio.copy.noAccessTitle)}
      body={t(studio.copy.noAccessBody)}
    >
      <DuncitButton
        testID="studio-gate-apply"
        label={t(studio.copy.cta)}
        onPress={() => navigation.navigate(studio.applyRoute)}
      />
      <SignOutButton variant="outline" />
      {name ? (
        <Text testID="studio-gate-account" fontSize={12} color="$muted" textAlign="center">
          {t('studioApp.gate.signedInAs', { vars: { name } })}
        </Text>
      ) : null}
    </AccessMessage>
  );
}
