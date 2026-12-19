// Admin additionally uses Open Sans (alongside the shell's Nunito) — self-hosted
// to drop the Google Fonts <link> in index.html.
import '@fontsource/open-sans/400.css';
import '@fontsource/open-sans/500.css';
import '@fontsource/open-sans/600.css';
import '@fontsource/open-sans/700.css';
import '@fontsource/open-sans/800.css';
import { mountPortal } from '@duncit/shell';
import { logs } from '@duncit/logs';
import { ADMIN_BUNDLE, ANALYTICS_BUNDLE, CAMPAIGN_HISTORY_BUNDLE, EXTERNAL_SURVEYS_BUNDLE, EXTERNAL_SURVEY_RECORDS_BUNDLE, HEALTH_APPEAL_BUNDLE, SOCIAL_CHATS_BUNDLE, STRATEGIC_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { urlConfigs } from './config/url-configs';
import { appConfig } from './config/app-config';
import { apolloClient } from './apollo';
import { createSessionUserLoader } from '@duncit/user-context';
import { ADMIN_ME } from './adminSession';
import App from './App';

const loadUser = createSessionUserLoader(apolloClient, { query: ADMIN_ME });

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.admin,
  // This portal's OWN namespace, layered over the shell chrome's. The WhatsApp
  // console lives in Marketing now, so the whatsapp namespace is loaded there.
  // ANALYTICS_BUNDLE for User Management → Users Dashboard, the Analytics console's own page.
  // CAMPAIGN_HISTORY_BUNDLE for a user's Campaigns tab (@duncit/campaign-history).
  // HEALTH_APPEAL_BUNDLE for the appeal status on a user's health history.
  // SOCIAL_CHATS_BUNDLE for a user's Chats tab, the CRM console's own section.
  // EXTERNAL_SURVEY_RECORDS_BUNDLE + externalSurveys.common.* for the Surveys tab's external survey answers.
  // STRATEGIC_BUNDLE for the name of a user's Strategic Network tab.
  i18nFallback: {
    ...flattenCatalogue(ADMIN_BUNDLE),
    ...flattenCatalogue(ANALYTICS_BUNDLE),
    ...flattenCatalogue(CAMPAIGN_HISTORY_BUNDLE),
    ...flattenCatalogue(HEALTH_APPEAL_BUNDLE),
    ...flattenCatalogue(SOCIAL_CHATS_BUNDLE),
    ...flattenCatalogue(STRATEGIC_BUNDLE),
    ...flattenCatalogue(EXTERNAL_SURVEY_RECORDS_BUNDLE),
    ...Object.fromEntries(Object.entries(flattenCatalogue(EXTERNAL_SURVEYS_BUNDLE)).filter(([key]) => key.startsWith('externalSurveys.common.'))),
  },
  loadUser,
  children: <App />,
});
