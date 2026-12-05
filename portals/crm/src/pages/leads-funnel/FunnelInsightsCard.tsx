import { useMutation } from '@apollo/client/react';
import { Alert, AlertTitle, CircularProgress, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { CrmLeadFunnelInput, MutationCrmLeadFunnelInsightsArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { LEAD_FUNNEL_INSIGHTS, type FunnelInsight } from '../../api/leadStages.gql';
import InsightsResult from './InsightsResult';

/**
 * AI insights beside the funnel, read for exactly the filters the funnel is
 * drawn with. Nothing is asked until the button is pressed; the page re-mounts
 * the card when the filters change, so an old reading never sits beside a new funnel.
 */
export default function FunnelInsightsCard({ input }: Readonly<{ input: CrmLeadFunnelInput }>) {
  const { t } = useTranslation();
  const [ask, { data, loading, error }] = useMutation<{ crmLeadFunnelInsights: FunnelInsight }, MutationCrmLeadFunnelInsightsArgs>(LEAD_FUNNEL_INSIGHTS);
  const insight = data?.crmLeadFunnelInsights;

  // A refusal is shown on the card from `error` and logged here for the developers.
  const run = () => fireAndForget(ask({ variables: { input } }), logs.portal.crm, 'LeadsFunnel', 'FunnelInsightsCard');

  return (
    <SectionCard
      title={t('crmFunnel.ai.title')}
      icon={<AutoAwesomeIcon color="primary" aria-hidden />}
      action={
        <DuncitButton size="small" variant={insight ? 'text' : 'contained'} onClick={run} disabled={loading} data-testid="funnel-ai-ask">
          {insight ? t('crmFunnel.ai.again') : t('crmFunnel.ai.ask')}
        </DuncitButton>
      }
    >
      <Stack spacing={1.5} aria-live="polite" aria-busy={loading}>
        {!insight && !loading && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('crmFunnel.ai.intro')}
          </Typography>
        )}
        {loading && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} role="status">
            <CircularProgress size={18} aria-hidden />
            <Typography variant="body2">{t('crmFunnel.ai.loading')}</Typography>
          </Stack>
        )}
        {error && !loading && (
          <Alert severity="error" data-testid="funnel-ai-error">
            <AlertTitle>{t('crmFunnel.ai.failed')}</AlertTitle>
            {parseApiError(error)}
          </Alert>
        )}
        {insight && !loading && <InsightsResult insight={insight} />}
      </Stack>
    </SectionCard>
  );
}
