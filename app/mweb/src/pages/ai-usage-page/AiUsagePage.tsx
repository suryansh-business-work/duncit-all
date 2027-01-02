import { Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { AiUsageSection } from '@duncit/forms';
import { useMyAiUsage, useRequestAiUsage } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** Menu → AI usage: the member's AI limit, what they used and a request for more. */
export default function AiUsagePage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { usage, loading, retry } = useMyAiUsage();
  const request = useRequestAiUsage();
  return (
    <Stack data-testid="ai-usage-page" spacing={2} sx={{ maxWidth: 640, mx: 'auto', pb: 4, ...RISE_CHILDREN_SX }}>
      <Stack spacing={0.5}>
        <Typography component="h1" sx={{ fontSize: 20, fontWeight: 600 }}>
          {t('aiLimits.page.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('aiLimits.page.subtitle')}
        </Typography>
      </Stack>
      <AiUsageSection
        t={t}
        usage={usage}
        loading={loading}
        onRetry={retry}
        formatDateTime={formatDateTime}
        onSubmit={request}
        errorText={(error) => parseApiError(error, t('aiLimits.request.failed'))}
      />
    </Stack>
  );
}
