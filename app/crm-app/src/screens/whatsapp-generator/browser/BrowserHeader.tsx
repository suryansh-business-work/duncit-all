import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ActionSheet } from '@/components/ActionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { IconButton } from '@/components/mobile/IconButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { TabBar } from '@/components/TabBar';
import { MOBILE } from '@/constants/design';
import type { WaAccount } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
import { CrmAppWhatsappFindHiddenDocument } from '@/graphql/whatsappGenerator';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { gqlRequest } from '@/services/graphql.client';

const WA_TABS = ['users', 'groups', 'communities'] as const;

const TAB_LABEL_KEY: Record<(typeof WA_TABS)[number], string> = {
  users: 'crmWaGen.tabs.users',
  groups: 'crmWaGen.tabs.groups',
  communities: 'crmWaGen.tabs.communities',
};
const SCOPE = 'crm-app/WhatsAppBrowser';

interface Props {
  tab: string;
  onTab: (tab: string) => void;
  accounts: readonly WaAccount[];
  /** The number of the account shown, which is then the one read; '' reads every connected one. */
  account: string;
  /** Picks the account shown. */
  accountFilter: ReactNode;
  /** The contacts changed, so the open list reads them again. */
  onChanged: () => void;
}

/** Extract (with or without recent messages) and looking up the numbers WhatsApp hides. */
function ExtractButtons({
  accounts,
  account,
  onChanged,
}: Readonly<Pick<Props, 'accounts' | 'account' | 'onChanged'>>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const running = useWaExtraction((s) => s.job?.status === 'RUNNING');
  const starting = useWaExtraction((s) => s.starting);
  const error = useWaExtraction((s) => s.error);
  const [menu, setMenu] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const { run, busy, error: hiddenError } = useWaAction('WhatsAppBrowser');
  const usable = accounts.filter(
    (item) => item.status === 'CONNECTED' && (account === '' || item.phone === account),
  );
  const connected = usable.length > 0;
  const offHint =
    account === '' ? t('crmWaGen.common.notConnected') : t('crmWaGen.accounts.notConnected');
  const off = !connected || running;
  // With no account chosen nothing is named, and every connected one is read.
  const accountId = account === '' ? null : usable.at(0)?.id;

  const extract = (readMessages: boolean) =>
    fireAndForget(
      useWaExtraction.getState().start(t('crmWaGen.extract.startFailed'), readMessages, accountId),
      logs.crmApp,
      SCOPE,
      'startExtraction',
    );
  const findHidden = () =>
    run('hidden', async () => {
      setFound(null);
      const { waResolveHiddenNumbers: count } = await gqlRequest(
        CrmAppWhatsappFindHiddenDocument,
        {},
      );
      setFound(
        count > 0 ? t('crmWaGen.extract.hiddenFound', { count }) : t('crmWaGen.extract.hiddenNone'),
      );
      onChanged();
    });
  const problem = error ?? hiddenError;

  return (
    <YStack gap="$2">
      <XStack alignItems="center" gap="$1">
        <YStack flex={1}>
          <DuncitButton
            label={running ? t('crmWaGen.extract.running') : t('crmWaGen.extract.main')}
            icon={<MaterialIcons name="bolt" size={MOBILE.iconSm} color={theme.accentText?.val} />}
            onPress={() => extract(false)}
            variant="outline"
            loading={starting || busy === 'hidden'}
            disabled={off}
            fullWidth
            testID="wa-extract"
          />
        </YStack>
        <IconButton
          icon={{ name: 'more-vert' }}
          label={t('crmWaGen.extract.more')}
          onPress={() => setMenu(true)}
          disabled={off || starting || busy !== null}
          testID="wa-extract-more"
        />
      </XStack>
      <Text color="$muted" fontSize="$2">
        {connected ? t('crmWaGen.extract.noLeads') : offHint}
      </Text>
      {problem ? <AuthAlert message={problem} testID="wa-extract-error" /> : null}
      {found ? <StatusBox tone="success" message={found} testID="wa-hidden-found" /> : null}
      <ActionSheet
        open={menu}
        title={t('crmWaGen.extract.more')}
        actions={[
          {
            key: 'messages',
            label: t('crmWaGen.extract.withMessages'),
            icon: 'forum',
            onPress: () => extract(true),
          },
          {
            key: 'hidden',
            label: t('crmWaGen.extract.hidden'),
            icon: 'manage-search',
            onPress: () => fireAndForget(findHidden(), logs.crmApp, SCOPE, 'findHidden'),
          },
        ]}
        onClose={() => setMenu(false)}
        testID="wa-extract-sheet"
      />
    </YStack>
  );
}

/** Above each of the browser's lists: the account shown, Extract, its progress notice, and the three tabs. */
export function BrowserHeader({
  tab,
  onTab,
  accounts,
  account,
  accountFilter,
  onChanged,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const running = useWaExtraction((s) => s.job?.status === 'RUNNING');
  const connected = accounts.some((item) => item.status === 'CONNECTED');
  return (
    <YStack gap="$3">
      {connected ? null : (
        <StatusBox tone="info" message={t('crmWaGen.page.cachedHint')} testID="wa-cached" />
      )}
      {accountFilter}
      <ExtractButtons accounts={accounts} account={account} onChanged={onChanged} />
      {running ? (
        <StatusBox
          tone="info"
          message={t('crm.tools.extractionInProgressDataUpdatesAutomatically')}
          testID="wa-extract-running"
        />
      ) : null}
      <TabBar
        tabs={WA_TABS.map((key) => ({ key, label: t(TAB_LABEL_KEY[key]) }))}
        active={tab}
        onChange={onTab}
        testID="wa-tab"
      />
    </YStack>
  );
}
