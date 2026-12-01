import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import CompetitorDialog from '../competitor-form';
import { COMPETITORS_LIST_PATH } from '../paths';
import { COMPETITOR_BUSINESSES, COMPETITOR_DETAIL, SYNC_COMPETITOR } from '../queries';
import SuggestionsTable from '../suggestions/SuggestionsTable';
import { useAction } from '../useAction';
import { usePolling } from '../usePolling';
import type { Business, Detail } from '../types';
import ContentTab from './ContentTab';
import OverviewTab from './OverviewTab';
import SourcesPanel from './SourcesPanel';

type Tab = 'overview' | 'sources' | 'content' | 'suggestions';

const tabItems = (t: Translate, detail?: Detail): DuncitTabItem<Tab>[] => [
  { value: 'overview', label: t('marketing.competitors.detail.tabOverview') },
  { value: 'sources', label: t('marketing.competitors.detail.tabSources', { vars: { count: String(detail?.sources.length ?? 0) } }) },
  { value: 'content', label: t('marketing.competitors.detail.tabContent') },
  { value: 'suggestions', label: t('marketing.competitors.detail.tabSuggestions') },
];

const DAYS = 90;

/** One competitor: what it does, its score in each business, its accounts, and what it posted. */
export default function CompetitorDetailPage() {
  const { t } = useTranslation();
  const { competitorId = '' } = useParams();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [editing, setEditing] = useState(false);
  const { busy, run } = useAction();
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery<{ competitorDetail: Detail }>(COMPETITOR_DETAIL, { variables: { id: competitorId, days: DAYS }, fetchPolicy: 'cache-and-network' });
  const businesses = useQuery<{ competitorBusinesses: Business[] }>(COMPETITOR_BUSINESSES);
  const [sync] = useMutation(SYNC_COMPETITOR, { variables: { id: competitorId } });
  const detail = data?.competitorDetail;
  const competitor = detail?.competitor;
  const syncing = competitor?.syncing === true;
  usePolling(syncing, startPolling, stopPolling);
  const tabs = useTabParam<Tab>({ items: tabItems(t, detail), fallback: 'overview' });

  const refresh = () => fireAndForget(refetch(), logs.portal.marketing, 'competitors', 'detail');
  const syncNow = () => {
    const job = async () => {
      if (await run('sync', () => sync(), t('marketing.competitors.syncStarted'))) await refetch();
    };
    fireAndForget(job(), logs.portal.marketing, 'competitors', 'sync');
  };

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="competitor-detail-page">
      <BackHeader
        title={competitor?.name ?? t('marketing.competitors.competitor')}
        eyebrow={competitor?.last_synced_at ? t('marketing.competitors.lastRead', { vars: { time: formatDateTime(competitor.last_synced_at) } }) : t('marketing.competitors.neverRead')}
        backTo={COMPETITORS_LIST_PATH}
        actions={
          competitor && (
            <Stack direction="row" spacing={1}>
              <DuncitButton size="small" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(true)}>
                {t('marketing.competitors.edit')}
              </DuncitButton>
              <DuncitButton size="small" variant="contained" startIcon={<SyncIcon />} loading={busy} disabled={syncing} onClick={syncNow}>
                {t(syncing ? 'marketing.competitors.syncing' : 'marketing.competitors.syncNow')}
              </DuncitButton>
            </Stack>
          )
        }
      />
      <QueryGuard loading={loading && !detail} error={detail ? undefined : error} notFound={!detail} loadingLabel={t('marketing.competitors.loading')}>
        {detail && competitor && (
          <>
            {error && <Alert severity="error">{parseApiError(error)}</Alert>}
            {competitor.status !== 'ACTIVE' && <Alert severity="info">{t('marketing.competitors.detail.notActive')}</Alert>}
            <DuncitTabs {...tabs} idPrefix="competitor" variant="scrollable" scrollButtons="auto" />
            <Box {...tabPanelProps('competitor', tabs.value)}>
              {tabs.value === 'overview' && <OverviewTab detail={detail} />}
              {tabs.value === 'sources' && <SourcesPanel owner="COMPETITOR" ownerId={competitor.id} sources={detail.sources} onChanged={refresh} />}
              {tabs.value === 'content' && <ContentTab competitorId={competitor.id} />}
              {tabs.value === 'suggestions' && <SuggestionsTable competitorId={competitor.id} />}
            </Box>
            <CompetitorDialog open={editing} competitor={competitor} businesses={businesses.data?.competitorBusinesses ?? []} businessId={competitor.business_ids[0] ?? ''} onClose={() => setEditing(false)} onSaved={refresh} />
          </>
        )}
      </QueryGuard>
    </Stack>
  );
}
