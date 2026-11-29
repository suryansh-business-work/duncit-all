import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader, type PortalTourStep } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import RunsGuide from '../activity-page/RunsGuide';
import { canEditCreative } from '../media-library-page/roles';
import { getBannerColumns } from './bannerColumns';
import { POD_BANNERS_TABLE, type PodBannerRow } from './queries';

const TOUR_ID = 'marketing.banners';
const NEW_PATH = '/studio/banners/new';
const getRowId = (row: PodBannerRow) => row.id;

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'banners-new', title: t('marketing.banners.tourNewTitle'), body: t('marketing.banners.tourNewBody') },
  { anchor: 'banners-table', title: t('marketing.banners.tourTableTitle'), body: t('marketing.banners.tourTableBody') },
];

/**
 * Marketing › Create › Banners: every banner made for a pod, newest first —
 * from a Duncit style in this console, or designed by an AI chat through the
 * MCP connector. A row opens the banner.
 */
export default function BannersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { user } = useUserData();
  const canEdit = canEditCreative(user?.roles);
  const fetchRows = useApolloTableFetch<PodBannerRow>(client, POD_BANNERS_TABLE, 'podBannersTable');
  const columns = useMemo(() => getBannerColumns(t), [t]);

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="banners-page">
      <PageHeader
        title={t('marketing.banners.title')}
        subtitle={t('marketing.banners.subtitle')}
        actions={
          canEdit ? (
            <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => navigate(NEW_PATH)} data-tour="banners-new" data-testid="banners-new">
              {t('marketing.banners.newBanner')}
            </DuncitButton>
          ) : undefined
        }
      />
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.banners.introSummary')}
        steps={[t('marketing.banners.introStep1'), t('marketing.banners.introStep2'), t('marketing.banners.introStep3')]}
        tour={tourSteps(t)}
      />
      <Box data-tour="banners-table">
        <DuncitTable<PodBannerRow>
          ariaLabel={t('marketing.banners.tableLabel')}
          tableId="marketing-pod-banners"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          onRowClick={(row) => navigate(`/studio/banners/${row.id}`)}
          emptyText={t('marketing.banners.empty')}
          searchPlaceholder={t('marketing.banners.search')}
          defaultSort={{ field: 'created_at', dir: 'desc' }}
        />
      </Box>
    </Stack>
  );
}
