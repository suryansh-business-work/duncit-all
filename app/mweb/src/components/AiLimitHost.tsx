import { useLocation, useNavigate } from 'react-router';
import { useDateFormat } from '@duncit/app-settings';
import { AiLimitHost as Host } from '@duncit/forms';
import { useRequestAiUsage } from '@duncit/user-context';
import { AI_USAGE_PATH, parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The "AI usage limit reached" dialog for the whole app. Signed-in members
 * only: there is nobody to raise the limit of otherwise.
 */
export default function AiLimitHost() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigate = useNavigate();
  const onOwnPage = useLocation().pathname === AI_USAGE_PATH;
  const request = useRequestAiUsage();
  return (
    <Host
      t={t}
      formatDateTime={formatDateTime}
      onSubmit={request}
      onSeeUsage={onOwnPage ? undefined : () => navigate(AI_USAGE_PATH)}
      errorText={(error) => parseApiError(error, t('aiLimits.request.failed'))}
    />
  );
}
