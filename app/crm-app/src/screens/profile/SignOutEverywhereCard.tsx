import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE } from '@/constants/design';
import { CrmAppSignOutEverywhereDocument } from '@/graphql/profile';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { useAuthStore } from '@/stores/auth.store';
import { errorMessage } from '@/utils/errors';

/**
 * End every session this account has open: a phone lost, a browser left signed
 * in. The server stops accepting every token issued before now, this app's
 * included, so the app signs out straight after.
 */
export function SignOutEverywhereCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const signOut = useAuthStore((s) => s.signOut);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setError(null);
    setBusy(true);
    try {
      await gqlRequest(CrmAppSignOutEverywhereDocument);
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('shell.profile.genericError')));
      return;
    } finally {
      setBusy(false);
    }
    setAsking(false);
    await signOut();
  };

  return (
    <Card title={t('shell.profile.security.sessionsTitle')} testID="profile-sessions">
      <Text color="$muted" fontSize="$2">
        {t('shell.profile.security.sessionsHint')}
      </Text>
      <XStack>
        <DuncitButton
          label={t('shell.profile.security.signOutAll')}
          onPress={() => setAsking(true)}
          variant="outline"
          tone="danger"
          icon={<MaterialIcons name="devices" size={MOBILE.iconSm} color={theme.danger?.val} />}
          testID="profile-sign-out-all"
        />
      </XStack>
      <ConfirmDialog
        open={asking}
        title={t('shell.profile.security.signOutAllTitle')}
        message={t('shell.profile.security.signOutAllMessage')}
        confirmLabel={t('shell.profile.security.signOutAll')}
        cancelLabel={t('shell.common.cancel')}
        danger
        busy={busy}
        error={error}
        onConfirm={() => fireAndForget(run(), logs.crmApp, 'crm-app/SignOutEverywhereCard', 'run')}
        onCancel={() => {
          setAsking(false);
          setError(null);
        }}
        testID="profile-sign-out-all-confirm"
      />
    </Card>
  );
}
