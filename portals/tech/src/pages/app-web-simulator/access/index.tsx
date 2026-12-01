import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import PeoplePanel from './PeoplePanel';
import RolesPanel from './RolesPanel';
import { permissionGroups } from './permissions';
import { ACCESS_OVERVIEW } from './queries';
import { useAccessWrites } from './useAccessWrites';

type TabKey = 'roles' | 'people';

/** Access Management: what each role may do in the simulator, and who was given more. */
export default function AccessPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(ACCESS_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const writes = useAccessWrites(refetch);
  const overview = data?.simulatorAccessOverview;
  const groups = useMemo(() => (overview ? permissionGroups(overview.permissions, overview.human_only, t) : []), [overview, t]);
  const items = useMemo(
    () => [
      { value: 'roles' as TabKey, label: t('simulatorAdmin.access.tabRoles') },
      { value: 'people' as TabKey, label: t('simulatorAdmin.access.tabPeople') },
    ],
    [t],
  );
  const tabs = useTabParam<TabKey>({ items, fallback: 'roles' });
  const Panel = tabs.value === 'people' ? PeoplePanel : RolesPanel;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.access')} subtitle={t('simulatorAdmin.access.subtitle')} />
      <DuncitTabs {...tabs} idPrefix="simulator-access" />
      <Box {...tabPanelProps('simulator-access', tabs.value)}>
        <QueryGuard loading={loading && !overview} error={overview ? undefined : error} errorText={error && parseApiError(error)}>
          {overview && <Panel overview={overview} groups={groups} writes={writes} />}
        </QueryGuard>
      </Box>
    </Stack>
  );
}
