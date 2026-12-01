import type { JSX } from 'react';
import { Route } from 'react-router';
import { WEBSITE_OCCASIONS_PATH } from '../website-experience/paths';
import WebsiteOccasionDetailPage from './detail';
import WebsiteOccasionEditorPage from './editor';
import WebsiteOccasionsPage from './index';

/** Marketing › Occasions › Website Occasions, each page behind the sign-in and its own error boundary. */
export const websiteOccasionRoutes = (authed: (page: JSX.Element) => JSX.Element) => (
  <>
    <Route path={WEBSITE_OCCASIONS_PATH} element={authed(<WebsiteOccasionsPage />)} />
    <Route path={`${WEBSITE_OCCASIONS_PATH}/new`} element={authed(<WebsiteOccasionEditorPage key="new" />)} />
    <Route path={`${WEBSITE_OCCASIONS_PATH}/:id/edit`} element={authed(<WebsiteOccasionEditorPage key="edit" />)} />
    <Route path={`${WEBSITE_OCCASIONS_PATH}/:id`} element={authed(<WebsiteOccasionDetailPage />)} />
  </>
);
