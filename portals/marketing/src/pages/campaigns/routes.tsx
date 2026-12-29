import { Fragment, Suspense, type JSX } from 'react';
import { Route } from 'react-router';
import { CAMPAIGN_CHANNELS } from '@duncit/utils';
import { Loader } from '@duncit/ui';
import Redirect from '../../components/Redirect';
import { CAMPAIGNS_PATH, CAMPAIGN_SETTINGS_PATH, CHANNEL_PATH, CONSENT_PATH, type CampaignChannel } from './channels';
import CampaignDashboardPage from './dashboard/CampaignDashboardPage';
import CampaignDetailPage from './detail/CampaignDetailPage';
import ChannelCampaignsPage from './list/ChannelCampaignsPage';
import { screensOf } from './registry';
import CampaignSettingsPage from './settings/CampaignSettingsPage';
import ConsentPage from './consent/ConsentPage';

type Authed = (page: JSX.Element) => JSX.Element;

/** A channel's addresses: its list, one campaign and, where it has one, its wizard. */
function channelRoutes(channel: CampaignChannel, authed: Authed) {
  const path = CHANNEL_PATH[channel];
  const { Wizard } = screensOf(channel);
  const wizard = Wizard && (
    <Suspense fallback={<Loader />}>
      <Wizard />
    </Suspense>
  );
  return (
    <Fragment key={channel}>
      <Route path={path} element={authed(<ChannelCampaignsPage key={channel} channel={channel} />)} />
      {wizard && <Route path={`${path}/new`} element={authed(wizard)} />}
      {wizard && <Route path={`${path}/:id/edit`} element={authed(wizard)} />}
      <Route path={`${path}/:id`} element={authed(<CampaignDetailPage key={channel} channel={channel} />)} />
    </Fragment>
  );
}

/** Everything under Campaigns, for the console's route table. Audiences have their own pages. */
export const campaignRoutes = (authed: Authed) => (
  <>
    <Route path={CAMPAIGNS_PATH} element={authed(<CampaignDashboardPage />)} />
    <Route path={CAMPAIGN_SETTINGS_PATH} element={authed(<CampaignSettingsPage />)} />
    <Route path={CONSENT_PATH} element={authed(<ConsentPage />)} />
    {CAMPAIGN_CHANNELS.map((channel) => channelRoutes(channel, authed))}
    {/* What these were called before they were campaigns: old bookmarks follow. */}
    <Route path="/notifications" element={<Redirect to={CHANNEL_PATH.NOTIFICATION} />} />
    <Route path="/app-popups" element={<Redirect to={CHANNEL_PATH.POPUP} />} />
    <Route path="/status" element={<Redirect to={CHANNEL_PATH.STATUS} />} />
  </>
);
