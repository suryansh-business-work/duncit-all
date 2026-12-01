import type { JSX } from 'react';
import { Route } from 'react-router';
import CompetitorsAnalysisPage from './analysis';
import CompetitorsDashboardPage from './dashboard';
import CompetitorDetailPage from './detail';
import CompetitorsListPage from './list';
import CompetitorsSettingsPage from './settings';
import CompetitorsSuggestionsPage from './suggestions';
import { COMPETITORS_ANALYSIS_PATH, COMPETITORS_LIST_PATH, COMPETITORS_PATH, COMPETITORS_SETTINGS_PATH, COMPETITORS_SUGGESTIONS_PATH } from './paths';

/** The routes of Marketing › Competitors, each behind the sign-in and its own error boundary. */
export const competitorRoutes = (authed: (element: JSX.Element) => JSX.Element) => (
  <>
    <Route path={COMPETITORS_PATH} element={authed(<CompetitorsDashboardPage />)} />
    <Route path={COMPETITORS_LIST_PATH} element={authed(<CompetitorsListPage />)} />
    <Route path={`${COMPETITORS_LIST_PATH}/:competitorId`} element={authed(<CompetitorDetailPage />)} />
    <Route path={COMPETITORS_ANALYSIS_PATH} element={authed(<CompetitorsAnalysisPage />)} />
    <Route path={COMPETITORS_SUGGESTIONS_PATH} element={authed(<CompetitorsSuggestionsPage />)} />
    <Route path={COMPETITORS_SETTINGS_PATH} element={authed(<CompetitorsSettingsPage />)} />
  </>
);
