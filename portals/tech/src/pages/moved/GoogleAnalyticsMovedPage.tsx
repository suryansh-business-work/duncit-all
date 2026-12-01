import { useTranslation } from '@duncit/shell';
import ConsoleMoved from '../../components/ConsoleMoved';
import { urlConfigs } from '../../config/url-configs';

/**
 * The old address of Google Analytics: each website's tag moved to the
 * Analytics console, beside the insights Google reports for it.
 * Route: /google-analytics
 */
export default function GoogleAnalyticsMovedPage() {
  const { t } = useTranslation();
  return (
    <ConsoleMoved
      title={t('tech.googleAnalytics.movedTitle')}
      body={t('tech.googleAnalytics.movedBody')}
      open={t('tech.googleAnalytics.movedOpen')}
      href={`${urlConfigs.analyticsUrl}/google-analytics`}
      testId="google-analytics-moved"
    />
  );
}
