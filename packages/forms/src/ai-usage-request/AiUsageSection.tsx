import { useState } from 'react';
import { Alert, Skeleton } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import AiUsagePanel from './AiUsagePanel';
import AiUsageRequestDialog from './AiUsageRequestDialog';
import type { AiUsageSectionProps } from './ai-usage-request.types';

/** A person's own AI usage with its loading and error states, and the request for more. */
export default function AiUsageSection({ t, usage, loading, onRetry, formatDateTime, onSubmit, errorText }: Readonly<AiUsageSectionProps>) {
  const [asking, setAsking] = useState(false);
  if (usage) {
    return (
      <>
        <AiUsagePanel t={t} usage={usage} formatDateTime={formatDateTime} onRequest={() => setAsking(true)} />
        {asking && <AiUsageRequestDialog t={t} onSubmit={onSubmit} onClose={() => setAsking(false)} errorText={errorText} />}
      </>
    );
  }
  if (loading) return <Skeleton variant="rounded" height={240} aria-label={t('aiLimits.page.loading')} />;
  return (
    <Alert
      severity="error"
      data-testid="ai-usage-error"
      action={
        <DuncitButton color="inherit" size="small" onClick={onRetry}>
          {t('aiLimits.page.retry')}
        </DuncitButton>
      }
    >
      {t('aiLimits.page.loadFailed')}
    </Alert>
  );
}
