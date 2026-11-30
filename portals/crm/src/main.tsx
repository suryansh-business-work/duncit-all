import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
import { CAMPAIGN_HISTORY_BUNDLE, CRM_BUNDLE, CRM_WA_BUNDLE, CRM_WA_GEN_BUNDLE, CRM_WA_LEADS_BUNDLE, SOCIAL_CHATS_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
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
    ...flattenCatalogue(CRM_WA_LEADS_BUNDLE),
    ...flattenCatalogue(SOCIAL_CHATS_BUNDLE),
  },
  loadUser,
  themeExtend: dataGrid,
  children: <App />,
});
