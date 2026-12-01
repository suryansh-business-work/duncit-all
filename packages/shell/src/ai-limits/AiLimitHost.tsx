import { useLocation, useNavigate } from 'react-router';
import { useDateFormat } from '@duncit/app-settings';
import { AiLimitHost as Host } from '@duncit/forms';
import { TAB_PARAM } from '@duncit/tabs';
import { useRequestAiUsage } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

/** The profile page's AI usage tab, the same address in every console. */
export const AI_USAGE_TAB_PATH = `/profile?${TAB_PARAM}=ai-usage`;

/** The "AI usage limit reached" dialog for every console, over its own copy, clock and profile page. */
export function AiLimitHost() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const request = useRequestAiUsage();
  return (
    <Host
      t={t}
      formatDateTime={formatDateTime}
      onSubmit={request}
      onSeeUsage={`${pathname}${search}` === AI_USAGE_TAB_PATH ? undefined : () => navigate(AI_USAGE_TAB_PATH)}
      errorText={(error) => parseApiError(error, t('aiLimits.request.failed'))}
    />
  );
}
