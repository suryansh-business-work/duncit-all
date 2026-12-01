import type { JSX } from 'react';
import { Route, useLocation } from 'react-router';
import Redirect from '../../components/Redirect';
import OccasionThemeEditorPage from './editor';
import OccasionsPage from './index';
import { APP_OCCASIONS_PATH, NEW_APP_THEME_PATH } from './paths';

const OLD_PATH = '/occasions';

/** A look's old address, whatever the look: everything after it is kept. */
function OldThemePath() {
  const { pathname } = useLocation();
  return <Redirect to={pathname.replace(OLD_PATH, APP_OCCASIONS_PATH)} />;
}

/** Marketing › Occasions › App Occasions, and the addresses it had before websites had occasions too. */
export const occasionRoutes = (authed: (page: JSX.Element) => JSX.Element) => (
  <>
    <Route path={APP_OCCASIONS_PATH} element={authed(<OccasionsPage />)} />
    <Route path={NEW_APP_THEME_PATH} element={authed(<OccasionThemeEditorPage />)} />
    <Route path={`${APP_OCCASIONS_PATH}/themes/:key`} element={authed(<OccasionThemeEditorPage />)} />
    <Route path={OLD_PATH} element={<Redirect to={APP_OCCASIONS_PATH} />} />
    <Route path={`${OLD_PATH}/themes/*`} element={<OldThemePath />} />
  </>
);
