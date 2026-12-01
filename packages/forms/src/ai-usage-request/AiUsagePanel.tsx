import { Alert, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { AI_STATE_KEYS, AI_STATE_TONES, aiLimitUsd, aiPercent, aiUsageFacts, aiUsageHeadline, aiUsageMessageKey } from '@duncit/utils';
import AiUsageBreakdown from './AiUsageBreakdown';
import AiUsageRequests from './AiUsageRequests';
import type { AiUsagePanelProps } from './ai-usage-request.types';

/**
 * A person's own AI usage: how much of their limit is used, when it starts
 * again, what it went on and from where, and their requests for more.
 */
export default function AiUsagePanel({ t, usage, formatDateTime, onRequest }: Readonly<AiUsagePanelProps>) {
  const tone = AI_STATE_TONES[usage.state];
  return (
    <Stack spacing={2} data-testid="ai-usage-panel">
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="h6" component="p" data-testid="ai-usage-headline">
                {aiUsageHeadline(usage, t)}
              </Typography>
              <Chip size="small" color={tone} label={t(AI_STATE_KEYS[usage.state])} data-testid="ai-usage-state" />
            </Stack>
            <LinearProgress
              variant="determinate"
              value={aiPercent(usage.percent)}
              color={tone}
              aria-label={t('aiLimits.page.meter', { vars: { percent: aiPercent(usage.percent) } })}
            />
            <Stack component="ul" spacing={0.25} sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {aiUsageFacts(usage, t, formatDateTime).map((fact) => (
                <Typography component="li" key={fact} variant="body2" sx={{ color: 'text.secondary' }}>
                  {fact}
                </Typography>
              ))}
            </Stack>
            <Alert severity={usage.can_use ? 'info' : 'warning'} data-testid="ai-usage-message">
              {t(aiUsageMessageKey(usage), { vars: { name: usage.stopped_name } })}
            </Alert>
            {usage.pending_request ? (
              <Alert severity="info" data-testid="ai-usage-pending">
                {t('aiLimits.request.pending', { vars: { amount: aiLimitUsd(usage.pending_request.requested_usd) } })}
              </Alert>
            ) : (
              <DuncitButton variant="contained" onClick={onRequest} sx={{ alignSelf: 'flex-start' }} data-testid="ai-usage-request">
                {t('aiLimits.dialog.request')}
              </DuncitButton>
            )}
          </Stack>
        </CardContent>
      </Card>
      {usage.subscription_calls > 0 && (
        <Alert severity="success" data-testid="ai-usage-subscription">
          <Typography variant="subtitle2">{t('aiLimits.page.subscriptionTitle')}</Typography>
          {t('aiLimits.page.subscriptionBody', { count: usage.subscription_calls })}
        </Alert>
      )}
      <AiUsageBreakdown t={t} usage={usage} />
      <AiUsageRequests t={t} requests={usage.requests} formatDateTime={formatDateTime} />
    </Stack>
  );
}
