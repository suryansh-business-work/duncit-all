import { mountPortal } from '@duncit/shell';
import { CAPTCHA_BUNDLE, EARN_ROLES_BUNDLE, EXTERNAL_SURVEYS_BUNDLE, flattenCatalogue, ONBOARDING_BUNDLE, VENUE_PLANS_BUNDLE } from '@duncit/app-settings';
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
  logsPortal: logs.portal.onboarding,
  // This portal's OWN namespace, layered over the shell chrome's. Shipping it
  // here is what compiles the copy into the build, so the onboarding queues
  // read correctly offline and before the Localization API answers.
  // The public meeting-booking page (/external/meeting-schedule/:role) adds
  // the Earn with Duncit booking copy and the captcha's words; the Surveys
  // section adds the external survey builder's, dashboard's and logs' copy, and
  // a venue's Plan tab the shared venue plans copy.
  i18nFallback: { ...flattenCatalogue(ONBOARDING_BUNDLE), ...flattenCatalogue(EXTERNAL_SURVEYS_BUNDLE), ...flattenCatalogue(EARN_ROLES_BUNDLE), ...flattenCatalogue(CAPTCHA_BUNDLE), ...flattenCatalogue(VENUE_PLANS_BUNDLE) },
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
