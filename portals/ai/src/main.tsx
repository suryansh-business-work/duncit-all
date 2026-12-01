import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
import { AI_ASK_DUNCIT_BUNDLE, AI_BUNDLE, AI_USAGE_LIMITS_BUNDLE, ASK_DUNCIT_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { urlConfigs } from './config/url-configs';
import { apolloClient } from './apollo';
import { appConfig } from './config/app-config';
import App from './App';

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.ai,
  // This console's OWN namespace, layered over the shell chrome's. The
  // aiMonitoring.* notice copy is separate — it renders on every surface, not
  // only here (rule 38).
  i18nFallback: {
    ...flattenCatalogue(AI_BUNDLE),
    ...flattenCatalogue(AI_ASK_DUNCIT_BUNDLE),
    ...flattenCatalogue(AI_USAGE_LIMITS_BUNDLE),
    ...flattenCatalogue(ASK_DUNCIT_BUNDLE),
  },
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
