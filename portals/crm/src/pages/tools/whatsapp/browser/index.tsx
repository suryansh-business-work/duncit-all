import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useExtraction } from '../extraction';
import type { WaRef } from './browser.gql';
import CommunitiesTab from './communities/CommunitiesTab';
import ExtractButtons from './ExtractButtons';
import GroupsTab from './groups/GroupsTab';
import { useQuickFilters } from './users/quickFilters';
import UsersTab from './users/UsersTab';

type BrowserTab = 'users' | 'groups' | 'communities';
const TAB_PREFIX = 'wa-browser';

/**
 * What was extracted from WhatsApp: people, groups and communities, each a server table. A community
 * opens its groups and a group opens its people. `connected` is false when only the last extraction
 * is here; it can still be filtered and added to leads.
 */
export default function WhatsAppBrowser({ connected }: Readonly<{ connected: boolean }>) {
  const { t } = useTranslation();
  const { setOnDone } = useExtraction();
  const tabs = useTabParam<BrowserTab>({
    items: [
      { value: 'users', label: t('crmWaGen.tabs.users') },
      { value: 'groups', label: t('crmWaGen.tabs.groups') },
      { value: 'communities', label: t('crmWaGen.tabs.communities') },
    ],
    fallback: 'users',
  });
  const quick = useQuickFilters();
  const [community, setCommunity] = useState<WaRef | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const reload = useCallback(() => refetchRef.current?.(), []);

  // A finished extraction reads the open table again.
  useEffect(() => {
    setOnDone(reload);
    return () => setOnDone(undefined);
  }, [setOnDone, reload]);

  const { onChange: setTab } = tabs;
  const { showGroup } = quick;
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
        <ExtractButtons connected={connected} onChanged={reload} />
      </Stack>
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {tabs.value === 'users' ? <UsersTab quick={quick} refetchRef={refetchRef} /> : null}
        {tabs.value === 'groups' ? (
          <GroupsTab community={community} onClearCommunity={clearCommunity} onOpenGroup={openGroup} connected={connected} refetchRef={refetchRef} />
        ) : null}
        {tabs.value === 'communities' ? <CommunitiesTab onOpenCommunity={openCommunity} refetchRef={refetchRef} /> : null}
      </Box>
    </Stack>
  );
}
