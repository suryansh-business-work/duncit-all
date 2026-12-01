import { useEffect } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useWaOps } from '@/features/wa/useWaOps';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
import { useRefreshAfterExtraction } from '@/features/whatsapp-generator/useRefreshAfterExtraction';
import { useWaAccounts, type WaAccountsState } from '@/features/whatsapp-generator/useWaAccounts';
import { useWaLogout } from '@/features/whatsapp-generator/useWaLogout';
import { CrmAppUserLeadStatsDocument } from '@/graphql/userLeads';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { WaOpsBar } from '@/screens/wa/WaOpsBar';
import { LogoutDialog } from './accounts/LogoutDialog';
import { WhatsAppAccounts } from './accounts/WhatsAppAccounts';
import { WhatsAppBrowser } from './browser/WhatsAppBrowser';

const SCOPE = 'crm-app/WhatsAppGenerator';
const NO_VARS = {};

/**
 * True when contacts of an extraction are there to show. Asked while the accounts are, not once
 * nothing is connected, so the QR does not move to the other layout while it is being scanned.
 */
function useHasCache(): boolean {
  const { data, refetch } = useGqlQuery(CrmAppUserLeadStatsDocument, NO_VARS);
  useRefreshAfterExtraction(refetch);
  const stats = data?.waLeadStats;
  return Boolean(stats && stats.total_contacts + stats.total_groups + stats.total_communities > 0);
}

function GeneratorBody({ wa, hasCache }: Readonly<{ wa: WaAccountsState; hasCache: boolean }>) {
  const { t } = useTranslation();
  const ops = useWaOps();
  const logout = useWaLogout(wa);
  const { leaving } = logout;
  const connected = wa.accounts.some((account) => account.status === 'CONNECTED');
  const top = (
    <YStack gap="$3">
      <WaOpsBar ops={ops} />
      <WhatsAppAccounts wa={wa} logout={logout} />
    </YStack>
  );
  return (
    <>
      {connected || hasCache ? (
        <WhatsAppBrowser top={top} accounts={wa.accounts} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          {top}
          <StatusBox
            tone="info"
            message={t('crmWaGen.page.connectHint')}
            testID="wa-connect-hint"
          />
        </ScrollView>
      )}
      {leaving ? (
        <LogoutDialog
          account={leaving}
          busy={wa.busy !== null}
          onClose={logout.close}
          onLogout={(addNext) =>
            fireAndForget(logout.confirm(leaving, addNext), logs.crmApp, SCOPE, 'logout')
          }
        />
      ) : null}
    </>
  );
}

/**
 * CRM › Tools › WhatsApp Lead Generator — the portal page on the phone: links WhatsApp accounts
 * through the OpenWA gateway (its address and key stay on the server; with nothing connected the QR
 * to scan is already on screen), then shows everyone, every group and every community they know, all
 * together or one account's. Nothing becomes a lead until a person filters, selects and adds it.
 */
export function WhatsAppGeneratorScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const wa = useWaAccounts();
  const hasCache = useHasCache();

  useEffect(() => {
    navigation.setOptions({ title: t('shell.nav.whatsappLeadGenerator') });
  }, [navigation, t]);

  // The latest extraction job, in case one was started elsewhere (the portal, another phone).
  useEffect(() => {
    fireAndForget(useWaExtraction.getState().load(), logs.crmApp, SCOPE, 'extraction');
  }, []);

  if (!wa.loaded) {
    return (
      <YStack flex={1} backgroundColor="$background" padding="$4">
        <StateView
          loading={wa.loading}
          error={wa.error}
          onRetry={() => fireAndForget(wa.refetch(), logs.crmApp, SCOPE, 'retry')}
        />
      </YStack>
    );
  }
  return (
    <YStack flex={1} backgroundColor="$background">
      <GeneratorBody wa={wa} hasCache={hasCache} />
    </YStack>
  );
}
