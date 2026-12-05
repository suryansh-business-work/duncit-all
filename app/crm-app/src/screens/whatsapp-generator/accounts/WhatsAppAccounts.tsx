import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { WA_GROUPS_ENGINE, waAccountsView } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { useGroupsEngine } from '@/features/whatsapp-generator/useGroupsEngine';
import type { WaAccountsState } from '@/features/whatsapp-generator/useWaAccounts';
import type { WaLogout } from '@/features/whatsapp-generator/useWaLogout';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { AccountRow } from './AccountRow';
import { LinkPanel } from './LinkPanel';

interface Props {
  wa: WaAccountsState;
  logout: WaLogout;
}

/**
 * The WhatsApp accounts the CRM works with — the portal's card. With none connected the QR to scan
 * is already there; once one is, it is listed with Log out, and another can be connected beside it.
 */
export function WhatsAppAccounts({ wa, logout }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const groupsEngine = useGroupsEngine();
  const { linking, linked } = waAccountsView(wa.accounts);
  const connected = wa.accounts.filter((account) => account.status === 'CONNECTED').length;
  return (
    <Card testID="wa-accounts">
      <XStack alignItems="center" gap="$2" flexWrap="wrap" marginBottom="$1">
        <Text fontWeight="700" fontSize="$5" role="heading">
          {t('crmWaGen.accounts.title')}
        </Text>
        <ToneChip
          label={t('crmWaGen.accounts.connected', { count: connected })}
          tone={connected > 0 ? 'success' : 'default'}
          testID="wa-accounts-connected"
        />
      </XStack>
      {logout.notice ? (
        <StatusBox tone="success" message={logout.notice} testID="wa-logged-out" />
      ) : null}
      {wa.actionError && !linking ? (
        <AuthAlert message={wa.actionError} testID="wa-accounts-error" />
      ) : null}
      {linked.length > 0 ? (
        <YStack gap="$2">
          {linked.map((account) => (
            <AccountRow key={account.id} account={account} wa={wa} onLogout={logout.ask} />
          ))}
        </YStack>
      ) : null}
      {linking ? (
        <LinkPanel
          key={linking.id}
          account={linking}
          wa={wa}
          canCancel={connected > 0}
          onLogout={logout.ask}
        />
      ) : null}
      {connected > 0 && !linking ? (
        <DuncitButton
          label={t('crmWaGen.accounts.add')}
          icon={<MaterialIcons name="add" size={MOBILE.iconSm} color={theme.accentText?.val} />}
          onPress={() => fireAndForget(wa.add(), logs.crmApp, 'crm-app/WhatsAppAccounts', 'add')}
          variant="outline"
          loading={wa.busy === 'add'}
          disabled={wa.busy !== null}
          fullWidth
          testID="wa-account-add"
        />
      ) : null}
      {connected > 0 && !linking && groupsEngine ? (
        <YStack gap="$1">
          <DuncitButton
            label={t('crmWaGen.accounts.addForGroups')}
            icon={
              <MaterialIcons name="group-add" size={MOBILE.iconSm} color={theme.accentText?.val} />
            }
            onPress={() =>
              fireAndForget(
                wa.add(WA_GROUPS_ENGINE),
                logs.crmApp,
                'crm-app/WhatsAppAccounts',
                'addForGroups',
              )
            }
            variant="outline"
            disabled={wa.busy !== null}
            fullWidth
            testID="wa-account-add-groups"
          />
          <Text color="$muted" fontSize="$2">
            {t('crmWaGen.accounts.addForGroupsHint')}
          </Text>
        </YStack>
      ) : null}
    </Card>
  );
}
