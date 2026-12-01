import { useDateFormat } from '@duncit/app-settings';
import { AiUsageSection } from '@duncit/forms';
import { useMyAiUsage, useRequestAiUsage } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';

/**
 * AI usage — how much of their AI limit the signed-in person has used, what it
 * went on and from where, and a request for more. The same page mWeb, the
 * native app and the CRM app show.
 */
export function AiUsageTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { usage, loading, retry } = useMyAiUsage();
  const request = useRequestAiUsage();
  const errorText = (error: unknown) => parseApiError(error, t('aiLimits.request.failed'));
  return <AiUsageSection t={t} usage={usage} loading={loading} onRetry={retry} formatDateTime={formatDateTime} onSubmit={request} errorText={errorText} />;
}
