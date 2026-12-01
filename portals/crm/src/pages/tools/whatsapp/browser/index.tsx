import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import type { WaAccount } from '../../../../components/wa-shared/waAccounts.gql';
import { useExtraction } from '../extraction';
import AccountFilter from './AccountFilter';
import type { WaRef } from './browser.gql';
import CommunitiesTab from './communities/CommunitiesTab';
import ExtractButtons from './ExtractButtons';
import GroupsTab from './groups/GroupsTab';
import { useContactFacets } from './useContactFacets';
import { useQuickFilters } from './users/quickFilters';
import UsersTab from './users/UsersTab';

type BrowserTab = 'users' | 'groups' | 'communities';
const TAB_PREFIX = 'wa-browser';

/**
 * What was extracted from WhatsApp: people, groups and communities, each a server table. A community
 * opens its groups and a group opens its people. The account filter limits all three, and what Extract
 * reads, to one account. With nothing connected the last extraction can still be filtered and added to leads.
 */
export default function WhatsAppBrowser({ accounts }: Readonly<{ accounts: readonly WaAccount[] }>) {
  const { t } = useTranslation();
  const connected = accounts.some((account) => account.status === 'CONNECTED');
  const { setOnDone } = useExtraction();
  const tabs = useTabParam<BrowserTab>({
    items: [
      { value: 'users', label: t('crmWaGen.tabs.users') },
      { value: 'groups', label: t('crmWaGen.tabs.groups') },
      { value: 'communities', label: t('crmWaGen.tabs.communities') },
    ],
    fallback: 'users',
  });
  const [account, setAccount] = useState('');
  const quick = useQuickFilters(account);
  const facets = useContactFacets(account);
  const [community, setCommunity] = useState<WaRef | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const { refetch: refetchFacets } = facets;
  const reload = useCallback(() => {
    refetchRef.current?.();
    fireAndForget(refetchFacets(), logs.portal.crm, 'WhatsAppBrowser', 'refetchFacets');
  }, [refetchFacets]);

  // A finished extraction reads the open table again.
  useEffect(() => {
    setOnDone(reload);
    return () => setOnDone(undefined);
  }, [setOnDone, reload]);

  const { onChange: setTab } = tabs;
  const { showGroup, clear } = quick;
  // A group or community picked before may not be one of this account's.
  const showAccount = useCallback(
    (phone: string) => {
      setAccount(phone);
      setCommunity(null);
      clear();
    },
    [clear],
  );
  const openGroup = useCallback(
    (group: WaRef) => {
      showGroup(group);
      setTab('users');
    },
    [showGroup, setTab],
  );
  const openCommunity = useCallback(
    (next: WaRef) => {
      setCommunity(next);
      setTab('groups');
    },
    [setTab],
  );
  const clearCommunity = useCallback(() => setCommunity(null), []);

  return (
    <Stack spacing={1.5}>
      {connected ? null : <Alert severity="info">{t('crmWaGen.page.cachedHint')}</Alert>}
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('crmWaGen.page.tabsLabel')} />
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <AccountFilter accounts={accounts} facets={facets.facets?.accounts ?? []} value={account} onChange={showAccount} />
          <ExtractButtons accounts={accounts} account={account} onChanged={reload} />
        </Stack>
      </Stack>
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {tabs.value === 'users' ? <UsersTab quick={quick} facets={facets} accounts={accounts} refetchRef={refetchRef} /> : null}
        {tabs.value === 'groups' ? (
          <GroupsTab
            account={account}
            accounts={accounts}
            community={community}
            onClearCommunity={clearCommunity}
            onOpenGroup={openGroup}
            connected={connected}
            refetchRef={refetchRef}
          />
        ) : null}
        {tabs.value === 'communities' ? (
          <CommunitiesTab account={account} accounts={accounts} onOpenCommunity={openCommunity} refetchRef={refetchRef} />
        ) : null}
      </Box>
    </Stack>
  );
}
