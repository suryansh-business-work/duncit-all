import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import type { ConnectedAccounts } from '@/features/profile/profile.types';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { TwoFactorCodeForm } from '@/forms/two-factor-setup';
import { CrmAppDisableTwoFactorDocument } from '@/graphql/profile';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { TwoFactorSetupSheet } from './TwoFactorSetupSheet';

interface Props {
  accounts: ConnectedAccounts;
  /** Reload the security facts after it is turned on or off. */
  onChanged: () => void;
}

/**
 * Turn the authenticator app off. It takes a current code (or a recovery code,
 * for a lost phone): an unlocked phone must not be enough to remove it.
 */
function DisableSheet({
  onClose,
  onDisabled,
}: Readonly<{ onClose: () => void; onDisabled: () => void }>) {
  const { t } = useTranslation();
  const disable = async (code: string) => {
    await gqlRequest(CrmAppDisableTwoFactorDocument, { code });
    haptics.success();
    onDisabled();
  };
  return (
    <TabSheet
      open
      title={t('shell.twoFactor.disableTitle')}
      onClose={onClose}
      testID="two-factor-disable-sheet"
    >
      <Text color="$muted">{t('shell.twoFactor.disableHint')}</Text>
      <TwoFactorCodeForm
        allowRecovery
        submitLabel={t('shell.twoFactor.turnOff')}
        onSubmit={disable}
        testID="two-factor-disable"
      />
    </TabSheet>
  );
}

/** Authenticator app: whether console sign-ins ask for its code, and turning it on or off. */
export function TwoFactorCard({ accounts, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState<'setup' | 'disable' | null>(null);
  const enabled = accounts.two_factor_enabled;
  const since = accounts.two_factor_enabled_at
    ? t('shell.twoFactor.enabledSince', {
        vars: { when: displayDateTime(accounts.two_factor_enabled_at) },
      })
    : t('shell.twoFactor.on');
  const codesLeft = t('shell.twoFactor.recoveryLeft', {
    vars: { count: String(accounts.two_factor_recovery_codes_left) },
  });
  const ink = enabled ? theme.danger?.val : theme.accentText?.val;

  return (
    <Card title={t('shell.twoFactor.title')} testID="profile-two-factor">
      <XStack>
        <ToneChip
          label={enabled ? t('shell.twoFactor.on') : t('shell.twoFactor.off')}
          tone={enabled ? 'success' : 'default'}
          testID="profile-two-factor-state"
        />
      </XStack>
      <Text color="$muted" fontSize="$2">
        {t('shell.twoFactor.hint')}
      </Text>
      {enabled ? <Text testID="profile-two-factor-status">{`${since} ${codesLeft}`}</Text> : null}
      <XStack>
        <DuncitButton
          label={enabled ? t('shell.twoFactor.turnOff') : t('shell.twoFactor.setUp')}
          onPress={() => setOpen(enabled ? 'disable' : 'setup')}
          variant="outline"
          tone={enabled ? 'danger' : 'primary'}
          icon={<MaterialIcons name="phonelink-lock" size={MOBILE.iconSm} color={ink} />}
          testID={enabled ? 'profile-two-factor-disable' : 'profile-two-factor-setup'}
        />
      </XStack>
      {open === 'setup' ? (
        <TwoFactorSetupSheet onClose={() => setOpen(null)} onEnabled={onChanged} />
      ) : null}
      {open === 'disable' ? (
        <DisableSheet
          onClose={() => setOpen(null)}
          onDisabled={() => {
            setOpen(null);
            onChanged();
          }}
        />
      ) : null}
    </Card>
  );
}
