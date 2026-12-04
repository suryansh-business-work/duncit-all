import { mountPortal } from '@duncit/shell';
import {
  flattenCatalogue,
  OPENWA_BUNDLE,
  SIMULATOR_ADMIN_BUNDLE,
  SIMULATOR_BUNDLE,
  SIMULATOR_EDITOR_BUNDLE,
  SIMULATOR_STUDIO_BUNDLE,
  SPEECH_BUNDLE,
  STATUS_BUNDLE,
  TECH_BUNDLE,
  TECH_MOBILE_BUNDLE,
} from '@duncit/app-settings';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
import { urlConfigs } from './config/url-configs';
import { apolloClient } from './apollo';
import { appConfig } from './config/app-config';
import App from './App';

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.tech,
  // This portal's OWN namespace, layered over the shell chrome's. Shipping it
  // here is what compiles the copy into the build, so the server console reads
  // correctly offline and before the API answers.
  // STATUS_BUNDLE too: the Status Reports table reads the same impact and
  // triage words the public status page writes them in, and one namespace for
  // both is what keeps the dropdown and the chip from drifting apart.
  i18nFallback: {
    ...flattenCatalogue(TECH_BUNDLE),
    ...flattenCatalogue(TECH_MOBILE_BUNDLE),
    ...flattenCatalogue(SPEECH_BUNDLE),
    ...flattenCatalogue(OPENWA_BUNDLE),
    ...flattenCatalogue(STATUS_BUNDLE),
    ...flattenCatalogue(SIMULATOR_BUNDLE),
    ...flattenCatalogue(SIMULATOR_ADMIN_BUNDLE),
    ...flattenCatalogue(SIMULATOR_STUDIO_BUNDLE),
    ...flattenCatalogue(SIMULATOR_EDITOR_BUNDLE),
  },
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
