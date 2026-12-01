import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle, Button, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { Loader, PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { GoogleAnalyticsConnection, GoogleAnalyticsSite } from '@duncit/gql-types';
import EntityAnalyticsPage from '../../entity-analytics/EntityAnalyticsPage';
import { SITE_LABEL_KEYS } from '../google-analytics-copy';
import { GOOGLE_ANALYTICS_SETUP } from '../queries';
import { GOOGLE_ANALYTICS_PAGE } from './page';
import { ConnectionNotice, NoTagNotice } from './SetupNotice';
import SiteSelect from './SiteSelect';
import { useInsightsSite } from './useInsightsSite';

interface InsightsProps {
  sites: readonly GoogleAnalyticsSite[];
  connection: GoogleAnalyticsConnection;
}

/** The chosen website's dashboard, or what is missing before there can be one. */
function SiteInsights({ sites, connection }: Readonly<InsightsProps>) {
  const { t } = useTranslation();
  const { shown, choose } = useInsightsSite(sites);
  if (!shown) return <PageHeader title={t(GOOGLE_ANALYTICS_PAGE.title)} subtitle={t('tech.googleAnalytics.empty')} />;

  const picker = <SiteSelect sites={sites} value={shown.site} onChange={choose} />;
  if (shown.measurement_id && connection.configured) {
    return <EntityAnalyticsPage page={GOOGLE_ANALYTICS_PAGE} site={shown.site} actions={picker} />;
  }
  return (
    <Stack spacing={3}>
      <PageHeader title={t(GOOGLE_ANALYTICS_PAGE.title)} subtitle={t(GOOGLE_ANALYTICS_PAGE.subtitle)} actions={picker} />
      {!shown.measurement_id && <NoTagNotice website={t(SITE_LABEL_KEYS[shown.site])} />}
      {!connection.configured && <ConnectionNotice connection={connection} />}
    </Stack>
  );
}

/**
 * Analytics > Google Analytics > Insights — one Duncit website's traffic, read
 * live from its own GA4 property: people, sessions and views, how they arrived,
 * where they are, what they use and the pages they read.
 */
export default function GoogleAnalyticsInsightsPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(GOOGLE_ANALYTICS_SETUP, { fetchPolicy: 'cache-and-network' });

  return (
    <Stack spacing={2} data-testid="google-analytics-insights-page">
      {!data && <PageHeader title={t(GOOGLE_ANALYTICS_PAGE.title)} subtitle={t(GOOGLE_ANALYTICS_PAGE.subtitle)} />}
      {!data && loading && <Loader variant="page" />}
      {error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch().catch(() => undefined)}>
              {t('analytics.page.retry')}
            </Button>
          }
        >
          <AlertTitle>{t('analytics.page.loadFailed')}</AlertTitle>
          {parseApiError(error)}
        </Alert>
      )}
      {data && <SiteInsights sites={data.googleAnalyticsSites} connection={data.googleAnalyticsConnection} />}
    </Stack>
  );
}
