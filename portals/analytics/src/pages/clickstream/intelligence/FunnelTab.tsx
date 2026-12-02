import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import FunnelResult from '../../product/funnels/FunnelResult';
import { FunnelForm, STARTER_FUNNEL, type FunnelValues } from '../../product/funnels/funnel-form';
import QueryState from '../common/QueryState';
import { CLICKSTREAM_FUNNEL, CLICKSTREAM_FUNNEL_OPTIONS } from './queries';

/** Any ordered path through the app, built with the Product funnel builder and counted on Clickstream events. */
export default function FunnelTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const [funnel, setFunnel] = useState<FunnelValues>(STARTER_FUNNEL);
  const options = useQuery(CLICKSTREAM_FUNNEL_OPTIONS, { variables: { filter } });
  const { data, loading, error } = useQuery(CLICKSTREAM_FUNNEL, { variables: { steps: funnel.steps, window_days: funnel.window_days, filter } });
  const result = data?.getClickstreamConversionFunnel;
  return (
    <Stack spacing={2} data-testid="clickstream-funnel">
      <SectionCard title={t('analytics.product.funnels.builder')}>
        <FunnelForm
          defaultValues={funnel}
          events={(options.data?.getClickstreamEventRegistry ?? []).map((row) => row.name)}
          screens={(options.data?.getClickstreamScreenPerformance.screens ?? []).map((row) => row.screen_name)}
          busy={loading}
          onSubmit={setFunnel}
        />
      </SectionCard>
      <QueryState loading={loading && !result} error={error} testId="clickstream-funnel-result">
        {result && <FunnelResult funnel={result} />}
      </QueryState>
    </Stack>
  );
}
