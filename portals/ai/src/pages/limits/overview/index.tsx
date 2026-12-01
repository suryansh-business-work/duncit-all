import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { useDateFormat } from '@duncit/app-settings';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_LIMITS_OVERVIEW, type LimitsOverview } from '../queries';
import LimitDialogs from '../shared/LimitDialogs';
import { useLimitActions } from '../shared/useLimitActions';
import BudgetCards from './BudgetCards';
import HowItWorks from './HowItWorks';
import NumbersRow from './NumbersRow';
import TopPeople from './TopPeople';

/**
 * Usage & Limits — the one screen that answers "who is using AI, what does it
 * cost, and is anybody stuck". Everything on it links to where it is changed.
 */
export default function AiLimitsOverviewPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error, refetch } = useQuery<{ aiLimitsOverview: LimitsOverview }>(AI_LIMITS_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const reload = useCallback(() => {
    refetch().catch(() => undefined);
  }, [refetch]);
  const actions = useLimitActions(reload);
  const overview = data?.aiLimitsOverview;

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('ai.limits.overview.title')}
        subtitle={overview ? t('ai.limits.overview.subtitle', { vars: { date: formatDateTime(overview.resets_at) } }) : undefined}
      />
      <QueryGuard loading={loading && !overview} error={overview ? undefined : error} errorText={t('ai.limits.loadFailed')} spinnerSx={{ py: 6 }}>
        {() =>
          overview ? (
            <Stack spacing={2}>
              {!overview.settings.enabled && <Alert severity="warning">{t('ai.limits.overview.off')}</Alert>}
              {overview.unpriced_models.length > 0 && (
                <Alert severity="info">{t('ai.limits.overview.unpriced', { vars: { models: overview.unpriced_models.join(', ') } })}</Alert>
              )}
              <BudgetCards channels={overview.channels} onChange={actions.openLimit} />
              <NumbersRow overview={overview} />
              <TopPeople people={overview.top_people} />
              <HowItWorks overview={overview} />
            </Stack>
          ) : null
        }
      </QueryGuard>
      <LimitDialogs actions={actions} />
    </Stack>
  );
}
