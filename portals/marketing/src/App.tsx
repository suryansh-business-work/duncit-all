import { Navigate, Route, Routes } from 'react-router';
import { ProfilePage, createAuthed } from '@duncit/shell';
import { NotifyHost } from '@duncit/dialogs';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/dashboard-page/DashboardPage';
import ContactsDashboardPage from './pages/contacts-page';
import AnalyticsOverviewPage from './pages/analytics-overview-page';
import AnalyticsSocialPage from './pages/analytics-social-page';
import AnalyticsContentPage from './pages/analytics-content-page';
import AnalyticsFunnelPage from './pages/analytics-funnel-page';
import AnalyticsAutomationPage from './pages/analytics-automation-page';
import AudiencesPage from './pages/audiences-page';
import CreateCrmAudiencePage from './pages/crm-audience-page/CreateCrmAudiencePage';
import AudienceListsPage from './pages/target-audience-page/AudienceListsPage';
import CreateAudienceListPage from './pages/target-audience-page/CreateAudienceListPage';
import AudienceListDetailPage from './pages/target-audience-page/AudienceListDetailPage';
import { campaignRoutes } from './pages/campaigns/routes';
import { competitorRoutes } from './pages/competitors/routes';
import ShortLinksPage from './pages/short-links-page/ShortLinksPage';
import ShortLinkDetailPage from './pages/short-links-page/ShortLinkDetailPage';
import ExternalLinksPage from './pages/external-links-page';
import SocialAccountsPage from './pages/social-accounts-page';
import SocialCalendarPage from './pages/social-calendar-page';
import PodPromosPage from './pages/pod-promos-page';
import InboxPage from './pages/inbox-page';
import DmOverviewPage from './pages/direct-messages/overview';
import DmChatPage from './pages/direct-messages/chat';
import DmAutomationPage from './pages/direct-messages/automation';
import FollowersPage from './pages/direct-messages/followers';
import OutreachPage from './pages/outreach-page';
import AgentsPage from './pages/agents-page';
import { occasionRoutes } from './pages/occasions-page/routes';
import { websiteCampaignRoutes } from './pages/website-campaigns/routes';
import { websiteOccasionRoutes } from './pages/website-occasions/routes';
import AdsApprovalsPage from './pages/ads-approvals-page/AdsApprovalsPage';
import LiveAdsPage from './pages/live-ads-page/LiveAdsPage';
import BoostsPage from './pages/boosts-page/BoostsPage';
import AdsSettingsPage from './pages/ads-settings-page/AdsSettingsPage';
import IntegrationsPage from './pages/settings-page/IntegrationsPage';
import ActivityPage from './pages/activity-page';
import ApprovalsPage from './pages/approvals-page';
import TasksPage from './pages/tasks-page';
import ReelProjectsPage from './pages/reels/projects-list';
import ReelStudioPage from './pages/reels/studio/lazy';
import VideoGenerationPage from './pages/video-generation';
import VideoProjectPage from './pages/video-generation/project';
import BannersPage from './pages/banners-page';
import NewBannerPage from './pages/banners-page/new/NewBannerPage';
import BannerDetailPage from './pages/banners-page/detail/BannerDetailPage';
import MediaLibraryPage from './pages/media-library-page';
import GoogleDrivePage from './pages/google-drive-page';
import AppShell from './components/AppShell';
import { MovedToCommunications, MovedToLoyalty } from './components/MovedPages';
import Redirect from './components/Redirect';
import InboxRedirect from './components/InboxRedirect';
import { COMMENTS_PATH, DM_AUTOMATION_PATH, DM_PATH, FOLLOWERS_PATH, SOCIAL_ACCOUNTS_PATH, VIDEO_GENERATION_PATH } from './lib/routes';
import { getToken } from './lib/session';

const authed = createAuthed({ getToken, wrap: (el) => <AppShell>{el}</AppShell> });

/**
 * The route table. Pages live under the section that owns them (Direct messages,
 * Publishing, Outreach, Campaigns, Analytics, Settings); the old flat addresses
 * redirect, query string included, so bookmarks and the OAuth callback keep
 * landing.
 */
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/profile" element={authed(<ProfilePage />)} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={authed(<DashboardPage />)} />
        {/* Overview: what is waiting on a person, and the record of every run */}
        <Route path="/tasks" element={authed(<TasksPage />)} />
        <Route path="/approvals" element={authed(<ApprovalsPage />)} />
        <Route path="/activity" element={authed(<ActivityPage />)} />
        {/* Direct messages: every network, one network's chat, and the comments on posts */}
        <Route path={DM_PATH} element={authed(<DmOverviewPage />)} />
        <Route path={COMMENTS_PATH} element={authed(<InboxPage />)} />
        <Route path={DM_AUTOMATION_PATH} element={authed(<DmAutomationPage />)} />
        <Route path={FOLLOWERS_PATH} element={authed(<FollowersPage />)} />
        <Route path={`${DM_PATH}/:network`} element={authed(<DmChatPage />)} />
        <Route path="/social/inbox" element={<InboxRedirect />} />
        {/* Social accounts moved to Settings; the OAuth callback still lands on the old address */}
        <Route path={SOCIAL_ACCOUNTS_PATH} element={authed(<SocialAccountsPage />)} />
        <Route path="/social/accounts" element={<Redirect to={SOCIAL_ACCOUNTS_PATH} />} />
        <Route path="/social-accounts" element={<Redirect to={SOCIAL_ACCOUNTS_PATH} />} />
        {/* Publishing */}
        <Route path="/publish/calendar" element={authed(<SocialCalendarPage />)} />
        <Route path="/publish/pod-promos" element={authed(<PodPromosPage />)} />
        <Route path="/social-calendar" element={<Redirect to="/publish/calendar" />} />
        {/* Create: Reel Studio — the studio itself is fetched when a reel is opened */}
        <Route path="/studio/reels" element={authed(<ReelProjectsPage />)} />
        <Route path="/studio/reels/:projectId" element={authed(<ReelStudioPage />)} />
        {/* Create: Video Generation — clips from the marketer's own GPU, edited in Reel Studio's editor */}
        <Route path={VIDEO_GENERATION_PATH} element={authed(<VideoGenerationPage />)} />
        <Route path={`${VIDEO_GENERATION_PATH}/:projectId`} element={authed(<VideoProjectPage />)} />
        {/* Create: pod banners and the Media Library they are made from */}
        <Route path="/studio/banners" element={authed(<BannersPage />)} />
        <Route path="/studio/banners/new" element={authed(<NewBannerPage />)} />
        <Route path="/studio/banners/:bannerId" element={authed(<BannerDetailPage />)} />
        <Route path="/studio/media" element={authed(<MediaLibraryPage />)} />
        {/* Create: the Google Drive the reels and the library are cut from */}
        <Route path="/studio/google-drive" element={authed(<GoogleDrivePage />)} />
        {/* Outreach: multi-step sequences to the leads */}
        <Route path="/outreach/sequences" element={authed(<OutreachPage />)} />
        {/* Automation: the agents that plan with Claude and act through code */}
        <Route path="/automation/agents" element={authed(<AgentsPage />)} />
        {/* Campaigns and the channels they go out on */}
        <Route path="/audience" element={authed(<AudiencesPage />)} />
        <Route path="/audience/in-app" element={authed(<AudienceListsPage kind="IN_APP" />)} />
        <Route path="/audience/in-app/new" element={authed(<CreateAudienceListPage />)} />
        <Route path="/audience/crm" element={authed(<AudienceListsPage kind="CRM" />)} />
        <Route path="/audience/crm/new" element={authed(<CreateCrmAudiencePage />)} />
        <Route path="/audience/new" element={<Redirect to="/audience/in-app/new" />} />
        <Route path="/audience/:listId" element={authed(<AudienceListDetailPage />)} />
        {campaignRoutes(authed)}
        {websiteCampaignRoutes(authed)}
        {/* Competitors: the dashboard, who is tracked, the comparison, the suggestions and the settings */}
        {competitorRoutes(authed)}
        {/* Mail Preferences moved to Communications and Coupons to Loyalty: old bookmarks follow. */}
        <Route path="/campaigns/mail-preferences" element={<MovedToCommunications to="/emails/mail-preferences" />} />
        <Route path="/coupons/*" element={<MovedToLoyalty />} />
        {/* Tools: the links */}
        <Route path="/short-links" element={authed(<ShortLinksPage />)} />
        <Route path="/short-links/:linkId" element={authed(<ShortLinkDetailPage />)} />
        <Route path="/external-links" element={authed(<ExternalLinksPage />)} />
        {/* The same detail page: an external link's analytics are the same
            analytics, and it reads which list to go Back to off the path. */}
        <Route path="/external-links/:linkId" element={authed(<ShortLinkDetailPage />)} />
        {/* Occasions */}
        {occasionRoutes(authed)}
        {websiteOccasionRoutes(authed)}
        {/* Ads */}
        <Route path="/ads-approvals" element={authed(<AdsApprovalsPage />)} />
        <Route path="/live-ads" element={authed(<LiveAdsPage />)} />
        <Route path="/boosts" element={authed(<BoostsPage />)} />
        <Route path="/ads-settings" element={authed(<AdsSettingsPage />)} />
        {/* Analytics */}
        <Route path="/analytics/overview" element={authed(<AnalyticsOverviewPage />)} />
        <Route path="/analytics/social" element={authed(<AnalyticsSocialPage />)} />
        <Route path="/analytics/content" element={authed(<AnalyticsContentPage />)} />
        <Route path="/analytics/funnel" element={authed(<AnalyticsFunnelPage />)} />
        <Route path="/analytics/automation" element={authed(<AnalyticsAutomationPage />)} />
        <Route path="/analytics/contacts" element={authed(<ContactsDashboardPage />)} />
        <Route path="/contacts" element={<Redirect to="/analytics/contacts" />} />
        {/* Settings */}
        <Route path="/settings/integrations" element={authed(<IntegrationsPage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <NotifyHost />
    </>
  );
}
