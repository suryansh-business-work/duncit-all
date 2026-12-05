import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { waAccountLabel, waConnectionStatusView, waOnGroupsEngine } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import type { WaAccount } from '@/features/wa/types';
import type { WaAccountsState } from '@/features/whatsapp-generator/useWaAccounts';
import { useTranslation } from '@/hooks/useTranslation';

const SCOPE = 'crm-app/WhatsAppAccounts';

interface Props {
  account: WaAccount;
  wa: WaAccountsState;
  onLogout: (account: WaAccount) => void;
}

/** One linked account: who it is, how it is doing, and Disconnect / Reconnect / Log out. */
export function AccountRow({ account, wa, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
  const view = waConnectionStatusView(account.status);
  const connected = account.status === 'CONNECTED';
  const busy = wa.busy !== null;
  const vars = { account: label };
  const id = `wa-account-${account.id}`;
  const reconnect = () =>
    fireAndForget(
      wa.start(account.id, account.status === 'ERROR'),
      logs.crmApp,
      SCOPE,
      'reconnect',
    );
  return (
    <YStack {...SURFACE} gap="$2" testID={id}>
      <XStack alignItems="center" gap="$3">
        <MaterialCommunityIcons
          name="whatsapp"
          size={28}
          color={connected ? theme.success?.val : theme.muted?.val}
          accessibilityElementsHidden
        />
        <YStack flex={1} gap="$1">
          <XStack alignItems="center" gap="$2" flexWrap="wrap">
            <Text fontWeight="700">{label}</Text>
            <ToneChip label={t(view.labelKey)} tone={view.tone} testID={`${id}-status`} />
            {waOnGroupsEngine(account) ? (
              <ToneChip
                label={t('crmWaGen.accounts.engineGroups')}
                tone="default"
                testID={`${id}-engine`}
              />
            ) : null}
          </XStack>
          <Text color={account.last_error ? '$danger' : '$muted'} fontSize="$2">
            {account.last_error || t('crm.tools.sessionSaved')}
          </Text>
        </YStack>
      </XStack>
      <XStack gap="$2" justifyContent="flex-end" flexWrap="wrap">
        {connected ? (
          <DuncitButton
            label={t('crm.tools.disconnect')}
            accessibilityLabel={t('crmWaGen.accounts.disconnectOf', { vars })}
            onPress={() =>
              fireAndForget(wa.disconnect(account.id), logs.crmApp, SCOPE, 'disconnect')
            }
            variant="ghost"
            size="sm"
            disabled={busy}
            testID={`${id}-disconnect`}
          />
        ) : (
          <DuncitButton
            label={t('crmWaGen.accounts.reconnect')}
            accessibilityLabel={t('crmWaGen.accounts.reconnectOf', { vars })}
            onPress={reconnect}
            variant="outline"
            size="sm"
            disabled={busy || account.status === 'CONNECTING'}
            testID={`${id}-reconnect`}
          />
        )}
        <DuncitButton
          label={t('crmWaGen.accounts.logout')}
          accessibilityLabel={t('crmWaGen.accounts.logoutOf', { vars })}
          onPress={() => onLogout(account)}
          variant="outline"
          tone="danger"
          size="sm"
          disabled={busy}
          testID={`${id}-logout`}
        />
      </XStack>
    </YStack>
  );
}
