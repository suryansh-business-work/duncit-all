import { useQuery } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { Loader, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import LoadErrorAlert from './LoadErrorAlert';
import PodBannerRow from './PodBannerRow';
import { BANNER_PODS, type BannerPodsFilter } from './queries';

/** How many of the partner's next pods are offered at once (the Partner app's). */
const PAGE_SIZE = 25;

/**
 * Banners — a partner's upcoming pods, soonest first, each with Make banners:
 * the Partner app's PodBannersPanel and native's PodBannersCard. The slides are
 * rendered on the server from the pod and its venue's and host's banner kits.
 * It waits (loading) until the filter has a value, as both of them do.
 */
export default function PodBannersCard({ filter }: Readonly<{ filter: BannerPodsFilter }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(BANNER_PODS, {
    variables: {
      query: {
        page: 1,
        page_size: PAGE_SIZE,
        sort_by: 'pod_date_time',
        sort_dir: 'asc',
        filters: [{ field: filter.field, op: 'eq', value: filter.value }],
      },
    },
    skip: !filter.value,
    fetchPolicy: 'cache-and-network',
  });
  const pods = data?.podsTable.rows ?? [];

  let body;
  if (!filter.value || (loading && !data)) {
    body = <Loader size={24} sx={{ py: 3 }} />;
  } else if (error) {
    body = <LoadErrorAlert testId="pod-banners-load-error" message={parseApiError(error)} onRetry={() => refetch()} />;
  } else if (pods.length === 0) {
    body = (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="pod-banners-empty">
        {t('shell.podBanners.empty')}
      </Typography>
    );
  } else {
    body = (
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
        {pods.map((pod) => (
          <PodBannerRow key={pod.id} pod={pod} />
        ))}
      </Box>
    );
  }

  return (
    <SectionCard title={t('shell.podBanners.title')} subtitle={t('shell.podBanners.subtitle')}>
      {body}
    </SectionCard>
  );
}
