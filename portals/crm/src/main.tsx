import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
import { CAMPAIGN_HISTORY_BUNDLE, CRM_BUNDLE, CRM_FUNNEL_BUNDLE, CRM_MY_ACTIVITY_BUNDLE, CRM_WA_BUNDLE, CRM_WA_GEN_BUNDLE, CRM_WA_LEADS_BUNDLE, EXTERNAL_SURVEYS_BUNDLE, EXTERNAL_SURVEY_RECORDS_BUNDLE, MARKETING_BUNDLE, NOTETAKER_BUNDLE, SOCIAL_CHATS_BUNDLE, STRATEGIC_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { urlConfigs } from './config/url-configs';
import { apolloClient } from './apollo';
import { appConfig } from './config/app-config';
import { dataGrid } from './theme';
import App from './App';

const loadUser = createSessionUserLoader(apolloClient);

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.crm,

  // This console's OWN namespace, layered over the shell chrome's (rule 38).

  i18nFallback: {
    ...flattenCatalogue(CRM_BUNDLE),
    ...flattenCatalogue(CAMPAIGN_HISTORY_BUNDLE),
    ...flattenCatalogue(CRM_WA_BUNDLE),
    ...flattenCatalogue(CRM_WA_GEN_BUNDLE),
    ...flattenCatalogue(CRM_FUNNEL_BUNDLE),
    ...flattenCatalogue(CRM_MY_ACTIVITY_BUNDLE),
    ...flattenCatalogue(CRM_WA_LEADS_BUNDLE),
    ...flattenCatalogue(SOCIAL_CHATS_BUNDLE),
    // The names of a lead's Nearby and Strategic Network tabs.
    ...flattenCatalogue(STRATEGIC_BUNDLE),
    // The name of a lead's Meetings tab; the tab's own copy comes with @duncit/notetaker.
    'notetaker.linked.tab': flattenCatalogue(NOTETAKER_BUNDLE)['notetaker.linked.tab'],
    // The lead External Surveys tab: its own copy plus the survey labels (audience, verified) every survey screen shares.
    ...flattenCatalogue(EXTERNAL_SURVEY_RECORDS_BUNDLE),
    ...Object.fromEntries(Object.entries(flattenCatalogue(EXTERNAL_SURVEYS_BUNDLE)).filter(([key]) => key.startsWith('externalSurveys.common.'))),
    // The WhatsApp groups panel (@duncit/whatsapp-groups) speaks marketing.waHub.*, shared with Communications.
    ...Object.fromEntries(Object.entries(flattenCatalogue(MARKETING_BUNDLE)).filter(([key]) => key.startsWith('marketing.waHub.'))),
  },
  loadUser,
  themeExtend: dataGrid,
  children: <App />,
});
