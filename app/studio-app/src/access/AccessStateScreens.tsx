import { Spinner } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useLogout } from '@/hooks/useLogout';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import { currentStudio } from '@studio/variant/currentStudio';

import { AccessMessage } from './AccessMessage';
import { useRecheckStudioAccess } from './StudioAccessContext';

/** Sign out — every gate state offers it, so nobody is stuck on a wrong account. */
export function SignOutButton() {
  const { t } = useStudioCopy();
  const logout = useLogout();
  return (
    <DuncitButton
      testID="studio-gate-sign-out"
      label={t('studioApp.gate.signOut')}
      variant="ghost"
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
      <SignOutButton />
    </AccessMessage>
  );
}
