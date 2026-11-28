import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
// Via @duncit/app-settings, which already re-exports the i18n package — the
// portal gains the copy without gaining a dependency (and without the matching
// Dockerfile COPY that a new @duncit/* dep would silently require).
import {
  EMPLOYEE_EXPENSE_BUNDLE,
  EMPLOYEE_SELF_BUNDLE,
  EMPLOYEE_TARGETS_BUNDLE,
  HR_EMPLOYEE_BUNDLE,
  HR_SHARED_BUNDLE,
  flattenCatalogue,
} from '@duncit/app-settings';
import { urlConfigs } from './config/url-configs';
import { apolloClient } from './apollo';
import { appConfig } from './config/app-config';
import App from './App';

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.employee,
  // The claim copy this console shares with the Finance queue that decides on
  // it, and the monthly-target copy it shares with the Targets console, layered
  // over the shell chrome (rule 38).
  i18nFallback: {
    ...flattenCatalogue(EMPLOYEE_EXPENSE_BUNDLE),
    ...flattenCatalogue(EMPLOYEE_TARGETS_BUNDLE),
    // The HR record copy this console shares with the HR console (My HR record).
    ...flattenCatalogue(HR_EMPLOYEE_BUNDLE),
    // Payslip, leave, calendar and bank-change statuses and form messages shared
    // with the HR and Finance consoles, then this console's own screens.
    ...flattenCatalogue(HR_SHARED_BUNDLE),
    ...flattenCatalogue(EMPLOYEE_SELF_BUNDLE),
  },
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
