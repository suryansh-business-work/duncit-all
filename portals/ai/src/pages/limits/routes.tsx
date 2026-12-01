import type { JSX } from 'react';
import { Route } from 'react-router';
import AiLimitsOverviewPage from './overview';
import AiLimitPeoplePage from './people';
import AiLimitPlacesPage from './apps';
import AiUsageHistoryPage from './history';
import AiSubscriptionsPage from './subscriptions';
import AiLimitRequestsPage from './requests';
import AiLimitSettingsPage from './settings';

/** Usage & Limits: every page of the section, behind the portal's sign-in. */
export const limitsRoutes = (authed: (element: JSX.Element) => JSX.Element) => (
  <>
    <Route path="/limits" element={authed(<AiLimitsOverviewPage />)} />
    <Route path="/limits/people" element={authed(<AiLimitPeoplePage />)} />
    <Route path="/limits/apps" element={authed(<AiLimitPlacesPage />)} />
    <Route path="/limits/history" element={authed(<AiUsageHistoryPage />)} />
    <Route path="/limits/subscriptions" element={authed(<AiSubscriptionsPage />)} />
    <Route path="/limits/requests" element={authed(<AiLimitRequestsPage />)} />
    <Route path="/limits/settings" element={authed(<AiLimitSettingsPage />)} />
  </>
);
