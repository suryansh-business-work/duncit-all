import type { JSX } from 'react';
import { Route } from 'react-router';
import { WEBSITE_CAMPAIGNS_PATH } from '../website-experience/paths';
import WebsiteCampaignDetailPage from './detail';
import WebsiteCampaignEditorPage from './editor';
import WebsiteCampaignsPage from './index';

/** Marketing › Campaigns › Website Campaigns, each page behind the sign-in and its own error boundary. */
export const websiteCampaignRoutes = (authed: (page: JSX.Element) => JSX.Element) => (
  <>
    <Route path={WEBSITE_CAMPAIGNS_PATH} element={authed(<WebsiteCampaignsPage />)} />
    <Route path={`${WEBSITE_CAMPAIGNS_PATH}/new`} element={authed(<WebsiteCampaignEditorPage key="new" />)} />
    <Route path={`${WEBSITE_CAMPAIGNS_PATH}/:id/edit`} element={authed(<WebsiteCampaignEditorPage key="edit" />)} />
    <Route path={`${WEBSITE_CAMPAIGNS_PATH}/:id`} element={authed(<WebsiteCampaignDetailPage />)} />
  </>
);
