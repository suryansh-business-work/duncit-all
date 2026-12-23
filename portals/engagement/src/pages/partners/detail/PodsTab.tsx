import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNER_PODS, type IdVars, type PodsData } from '../../../lib/queries';
import type { EngagementFormat } from '../../../lib/format';
import CountBars from '../../../components/charts/CountBars';
import FeedList from './FeedList';

interface Props {
  partnerId: string;
  isBrand: boolean;
  format: EngagementFormat;
}

/** A host, venue or club admin's pods month by month and the latest ones; a Partner Brand's best sellers. */
export default function PodsTab({ partnerId, isBrand, format }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<PodsData, IdVars>(ENGAGEMENT_PARTNER_PODS, { variables: { id: partnerId } });
  const result = data?.engagementPartnerPods;
  const months = useMemo(() => result?.months ?? [], [result]);
  const pods = result?.pods ?? [];
  const products = result?.products ?? [];
  const series = useMemo(
    () => [
      { label: t('engagement.detail.pods.total'), data: months.map((month) => month.total) },
      { label: t('engagement.detail.pods.conducted'), data: months.map((month) => month.conducted) },
    ],
    [months, t]
  );

  return (
    <QueryGuard loading={loading && !result} error={error}>
      {() =>
        isBrand ? (
          <FeedList
            title={t('engagement.detail.products.top')}
            empty={t('engagement.detail.products.empty')}
            testId="partner-products"
            items={products.map((product) => ({
              id: product.id,
              primary: product.name,
              secondary: t('engagement.detail.products.line', { vars: { units: format.count(product.units), amount: format.money(product.revenue) } }),
            }))}
          />
        ) : (
          <Stack spacing={3}>
            <CountBars
              labels={months.map((month) => month.month)}
              series={series}
              ariaLabel={t('engagement.detail.pods.chartLabel')}
            />
            <FeedList
              title={t('engagement.detail.pods.latest')}
              empty={t('engagement.detail.pods.empty')}
              testId="partner-pods"
              items={pods.map((pod) => ({
                id: pod.id,
                primary: pod.title,
                secondary: t('engagement.detail.pods.line', { vars: { date: format.dateTime(pod.starts_at), attendees: format.count(pod.attendees) } }),
                end: pod.completed_at ? (
                  <Chip size="small" color="success" label={t('engagement.detail.pods.held')} />
                ) : (
                  <Chip size="small" variant="outlined" label={t('engagement.detail.pods.notHeld')} />
                ),
              }))}
            />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
