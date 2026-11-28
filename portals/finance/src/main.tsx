import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
// Via @duncit/app-settings, which already re-exports the i18n package — the
// portal gains the copy without gaining a dependency (and without the matching
// Dockerfile COPY that a new @duncit/* dep would silently require).
import {
  EMPLOYEE_EXPENSE_BUNDLE,
  FINANCE_BUNDLE,
  FINANCE_PAYROLL_BUNDLE,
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
  logsPortal: logs.portal.finance,
  // This portal's OWN namespace, layered over the shell chrome's. Shipping it
  // here is what compiles the copy into the build, so the payment screens read
  // correctly offline and before the Localization API answers (rule 38).
  // EMPLOYEE_EXPENSE_BUNDLE is shared with the Employee console, which files
  // the claims this portal decides on — one namespace, shipped by both ends.
  // HR_SHARED_BUNDLE carries the payroll statuses and form messages the HR and
  // Employee consoles share; FINANCE_PAYROLL_BUNDLE is this portal's payroll copy.
  i18nFallback: flattenCatalogue({ ...FINANCE_BUNDLE, ...EMPLOYEE_EXPENSE_BUNDLE, ...HR_SHARED_BUNDLE, ...FINANCE_PAYROLL_BUNDLE }),
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
