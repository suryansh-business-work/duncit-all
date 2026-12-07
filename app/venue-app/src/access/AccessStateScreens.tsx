import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useLogout } from '@/hooks/useLogout';
import { useMe } from '@/hooks/useMe';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useVenueCopy } from '@venue/i18n/useVenueCopy';

import { AccessMessage } from './AccessMessage';
import { useRecheckVenueAccess } from './VenueAccessContext';

/** Sign out — every gate state offers it, so nobody is stuck on a wrong account. */
function SignOutButton({ variant }: Readonly<{ variant: 'outline' | 'ghost' }>) {
  const { t } = useVenueCopy();
  const logout = useLogout();
  return (
    <DuncitButton
      testID="venue-gate-sign-out"
      label={t('venueApp.gate.signOut')}
      variant={variant}
      tone="neutral"
      onPress={() => fireAndForget(logout())}
    />
  );
}

/** While the account and its venues load. */
export function CheckingAccessScreen() {
  const { t } = useVenueCopy();
  return (
    <AccessMessage testID="venue-gate-checking" icon="store" title={t('venueApp.gate.checking')}>
      <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
    </AccessMessage>
  );
}

/** The venues could not be read: say so, and offer to try again. */
export function AccessErrorScreen() {
  const { t } = useVenueCopy();
  const recheck = useRecheckVenueAccess();
  return (
    <AccessMessage
      testID="venue-gate-error"
      icon="cloud-off"
      title={t('venueApp.gate.errorTitle')}
      body={t('venueApp.gate.errorBody')}
      alert
    >
      <DuncitButton testID="venue-gate-retry" label={t('venueApp.gate.retry')} onPress={recheck} />
      <SignOutButton variant="ghost" />
    </AccessMessage>
  );
}

/**
 * Signed in, but no venue on the account: Venue Studio is for venue owners.
 * "Register your venue" opens the member app's venue application; coming
 * back here looks again, so an approved venue opens the studio straight away.
 * The first focus is skipped: the gate has only just looked.
 */
export function NoVenueScreen() {
  const { t } = useVenueCopy();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const recheck = useRecheckVenueAccess();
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
      testID="venue-gate-no-venue"
      icon="add-business"
      title={t('venueApp.gate.noVenueTitle')}
      body={t('venueApp.gate.noVenueBody')}
    >
      <DuncitButton
        testID="venue-gate-register"
        label={t('venueApp.gate.register')}
        onPress={() => navigation.navigate('RegisterVenue')}
      />
      <SignOutButton variant="outline" />
      {name ? (
        <Text testID="venue-gate-account" fontSize={12} color="$muted" textAlign="center">
          {t('venueApp.gate.signedInAs', { vars: { name } })}
        </Text>
      ) : null}
    </AccessMessage>
  );
}
