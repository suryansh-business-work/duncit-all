import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import App from '../../src/App';
import { urlConfigs } from '../../src/config/url-configs';
import { setToken, clearToken } from '../../src/lib/session';
import { renderWithProviders } from '../testkit';

// Real `createAuthed` + real session gate; only the page bodies + toast host +
// shared ProfilePage are stubbed so routing is exercised end-to-end.
vi.mock('@duncit/dialogs', () => ({ NotifyHost: () => <div>notify-host</div> }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  ProfilePage: () => <div>profile-page</div>,
}));
vi.mock('../../src/components/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../src/pages/LoginPage', () => ({ default: () => <div>login-page</div> }));
vi.mock('../../src/pages/dashboard-page/DashboardPage', () => ({
  default: () => <div>welcome-page</div>,
}));
vi.mock('../../src/pages/analytics-overview-page', () => ({ default: () => <div>analytics-overview-page</div> }));
vi.mock('../../src/pages/analytics-social-page', () => ({ default: () => <div>analytics-social-page</div> }));
vi.mock('../../src/pages/analytics-content-page', () => ({ default: () => <div>analytics-content-page</div> }));
vi.mock('../../src/pages/analytics-funnel-page', () => ({ default: () => <div>analytics-funnel-page</div> }));
vi.mock('../../src/pages/analytics-automation-page', () => ({ default: () => <div>analytics-automation-page</div> }));
vi.mock('../../src/pages/contacts-page', () => ({
  default: () => <div>contacts-page</div>,
}));
vi.mock('../../src/pages/audiences-page', () => ({ default: () => <div>audiences-page</div> }));
vi.mock('../../src/pages/crm-audience-page/CreateCrmAudiencePage', () => ({
  default: () => <div>create-crm-audience-page</div>,
}));
// One page for both kinds of list; which kind is the route's to say.
vi.mock('../../src/pages/target-audience-page/AudienceListsPage', () => ({
  default: ({ kind }: { kind: string }) => <div>audience-lists-page:{kind}</div>,
}));
vi.mock('../../src/pages/target-audience-page/CreateAudienceListPage', () => ({
  default: () => <div>create-audience-list-page</div>,
}));
vi.mock('../../src/pages/target-audience-page/AudienceListDetailPage', () => ({
  default: () => <div>audience-list-detail-page</div>,
}));
vi.mock('../../src/pages/campaigns/dashboard/CampaignDashboardPage', () => ({ default: () => <div>campaign-dashboard-page</div> }));
vi.mock('../../src/pages/campaigns/settings/CampaignSettingsPage', () => ({ default: () => <div>campaign-settings-page</div> }));
// One page for every channel; which channel is the route's to say.
vi.mock('../../src/pages/campaigns/list/ChannelCampaignsPage', async () => {
  const { useLocation } = await import('react-router');
  return {
    default: ({ channel }: { channel: string }) => {
      const { search } = useLocation();
      return <div>{`campaigns-page:${channel}${search}`}</div>;
    },
  };
});
vi.mock('../../src/pages/campaigns/detail/CampaignDetailPage', async () => {
  const { useParams } = await import('react-router');
  return { default: ({ channel }: { channel: string }) => <div>{`campaign-detail-page:${channel}:${useParams().id}`}</div> };
});
vi.mock('../../src/pages/campaigns/email/EmailWizardPage', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>{`email-wizard-page:${useParams().id ?? 'new'}`}</div> };
});
vi.mock('../../src/pages/website-campaigns', () => ({ default: () => <div>website-campaigns-page</div> }));
vi.mock('../../src/pages/website-occasions', () => ({ default: () => <div>website-occasions-page</div> }));
// The record is read off the path; a new one has none.
vi.mock('../../src/pages/website-campaigns/detail', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>{`website-campaign-detail:${useParams().id}`}</div> };
});
vi.mock('../../src/pages/website-campaigns/editor', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>{`website-campaign-editor:${useParams().id ?? 'new'}`}</div> };
});
vi.mock('../../src/pages/website-occasions/detail', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>{`website-occasion-detail:${useParams().id}`}</div> };
});
vi.mock('../../src/pages/website-occasions/editor', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>{`website-occasion-editor:${useParams().id ?? 'new'}`}</div> };
});
// App Occasions shows where it landed, so a redirect can be seen to keep the query string.
vi.mock('../../src/pages/occasions-page/index', async () => {
  const { useLocation } = await import('react-router');
  return { default: () => <div>{`app-occasions-page${useLocation().search}`}</div> };
});
vi.mock('../../src/pages/occasions-page/editor', async () => {
  const { useLocation, useParams } = await import('react-router');
  return {
    default: () => {
      const { pathname, search } = useLocation();
      return <div>{`app-theme-editor:${useParams().key ?? 'new'}:${pathname}${search}`}</div>;
    },
  };
});
vi.mock('../../src/pages/ads-approvals-page/AdsApprovalsPage', () => ({
  default: () => <div>ads-approvals-page</div>,
}));
vi.mock('../../src/pages/live-ads-page/LiveAdsPage', () => ({
  default: () => <div>live-ads-page</div>,
}));
vi.mock('../../src/pages/boosts-page/BoostsPage', () => ({
  default: () => <div>boosts-page</div>,
}));
vi.mock('../../src/pages/ads-settings-page/AdsSettingsPage', () => ({
  default: () => <div>ads-settings-page</div>,
}));
vi.mock('../../src/pages/settings-page/IntegrationsPage', () => ({
  default: () => <div>integrations-page</div>,
}));
// Shows where it landed, so a redirect can be seen to keep the query string.
vi.mock('../../src/pages/social-accounts-page', async () => {
  const { useLocation } = await import('react-router');
  return {
    default: () => {
      const { search } = useLocation();
      return <div>social-accounts-page{search}</div>;
    },
  };
});
vi.mock('../../src/pages/social-calendar-page', () => ({
  default: () => <div>social-calendar-page</div>,
}));
vi.mock('../../src/pages/pod-promos-page', () => ({ default: () => <div>pod-promos-page</div> }));
vi.mock('../../src/pages/outreach-page', () => ({ default: () => <div>outreach-page</div> }));
vi.mock('../../src/pages/agents-page', () => ({ default: () => <div>agents-page</div> }));
vi.mock('../../src/pages/activity-page', () => ({ default: () => <div>activity-page</div> }));
vi.mock('../../src/pages/inbox-page', () => ({ default: () => <div>inbox-page</div> }));
vi.mock('../../src/pages/direct-messages/overview', () => ({ default: () => <div>dm-overview-page</div> }));
vi.mock('../../src/pages/direct-messages/automation', () => ({ default: () => <div>dm-automation-page</div> }));
vi.mock('../../src/pages/direct-messages/followers', () => ({ default: () => <div>followers-page</div> }));
// The network it opens is read off the path.
vi.mock('../../src/pages/direct-messages/chat', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>dm-chat-page:{useParams().network}</div> };
});
vi.mock('../../src/pages/approvals-page', () => ({ default: () => <div>approvals-page</div> }));
vi.mock('../../src/pages/tasks-page', () => ({ default: () => <div>tasks-page</div> }));
vi.mock('../../src/pages/reels/projects-list', () => ({ default: () => <div>reel-projects-page</div> }));
vi.mock('../../src/pages/banners-page', () => ({ default: () => <div>banners-page</div> }));
vi.mock('../../src/pages/banners-page/new/NewBannerPage', () => ({ default: () => <div>new-banner-page</div> }));
// The banner it opens is read off the path.
vi.mock('../../src/pages/banners-page/detail/BannerDetailPage', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>banner-detail-page:{useParams().bannerId}</div> };
});
vi.mock('../../src/pages/media-library-page', () => ({ default: () => <div>media-library-page</div> }));
// The studio route mounts the lazy wrapper; the reel it opens is read off the path.
vi.mock('../../src/pages/reels/studio/lazy', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>reel-studio-page:{useParams().projectId}</div> };
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearToken();
});

describe('App routing', () => {
  it.each([
    ['/', 'welcome-page'],
    ['/tasks', 'tasks-page'],
    ['/approvals', 'approvals-page'],
    ['/activity', 'activity-page'],
    ['/profile', 'profile-page'],
    ['/analytics/overview', 'analytics-overview-page'],
    ['/analytics/social', 'analytics-social-page'],
    ['/analytics/content', 'analytics-content-page'],
    ['/analytics/funnel', 'analytics-funnel-page'],
    ['/analytics/automation', 'analytics-automation-page'],
    ['/analytics/contacts', 'contacts-page'],
    ['/audience', 'audiences-page'],
    ['/audience/in-app', 'audience-lists-page:IN_APP'],
    ['/audience/in-app/new', 'create-audience-list-page'],
    ['/audience/crm', 'audience-lists-page:CRM'],
    ['/audience/crm/new', 'create-crm-audience-page'],
    // The wizard's old address.
    ['/audience/new', 'create-audience-list-page'],
    ['/audience/l1', 'audience-list-detail-page'],
    ['/campaigns', 'campaign-dashboard-page'],
    ['/campaigns/settings', 'campaign-settings-page'],
    ['/campaigns/email', 'campaigns-page:EMAIL'],
    ['/campaigns/email/c1', 'campaign-detail-page:EMAIL:c1'],
    ['/campaigns/whatsapp', 'campaigns-page:WHATSAPP'],
    ['/campaigns/whatsapp/c1', 'campaign-detail-page:WHATSAPP:c1'],
    ['/campaigns/app/notifications', 'campaigns-page:NOTIFICATION'],
    ['/campaigns/app/popups', 'campaigns-page:POPUP'],
    ['/campaigns/app/status/c1', 'campaign-detail-page:STATUS:c1'],
    ['/campaigns/social/instagram', 'campaigns-page:INSTAGRAM'],
    ['/campaigns/social/x/c1', 'campaign-detail-page:X:c1'],
    ['/campaigns/website', 'website-campaigns-page'],
    ['/campaigns/website/new', 'website-campaign-editor:new'],
    ['/campaigns/website/new?template=referral', 'website-campaign-editor:new'],
    ['/campaigns/website/c1', 'website-campaign-detail:c1'],
    ['/campaigns/website/c1/edit', 'website-campaign-editor:c1'],
    ['/occasions/website', 'website-occasions-page'],
    ['/occasions/website/new', 'website-occasion-editor:new'],
    ['/occasions/website/o1', 'website-occasion-detail:o1'],
    ['/occasions/website/o1/edit', 'website-occasion-editor:o1'],
    ['/occasions/app', 'app-occasions-page'],
    ['/occasions/app/themes/new', 'app-theme-editor:new:/occasions/app/themes/new'],
    ['/occasions/app/themes/diwali', 'app-theme-editor:diwali:/occasions/app/themes/diwali'],
    ['/ads-approvals', 'ads-approvals-page'],
    ['/live-ads', 'live-ads-page'],
    ['/boosts', 'boosts-page'],
    ['/ads-settings', 'ads-settings-page'],
    ['/dms', 'dm-overview-page'],
    ['/dms/comments', 'inbox-page'],
    ['/dms/instagram', 'dm-chat-page:instagram'],
    // Not a network's chat: Automation has an address of its own under the same path.
    ['/dms/automation', 'dm-automation-page'],
    ['/dms/followers', 'followers-page'],
    ['/settings/social-accounts', 'social-accounts-page'],
    ['/publish/calendar', 'social-calendar-page'],
    ['/publish/pod-promos', 'pod-promos-page'],
    ['/studio/reels', 'reel-projects-page'],
    ['/studio/reels/DUN-REEL-1', 'reel-studio-page:DUN-REEL-1'],
    ['/studio/banners', 'banners-page'],
    ['/studio/banners/new', 'new-banner-page'],
    ['/studio/banners/b1', 'banner-detail-page:b1'],
    ['/studio/media', 'media-library-page'],
    ['/outreach/sequences', 'outreach-page'],
    ['/automation/agents', 'agents-page'],
    ['/settings/integrations', 'integrations-page'],
  ])('renders %s behind auth', (path, text) => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  // The wizard is fetched when it is opened.
  it.each([
    ['/campaigns/email/new', 'email-wizard-page:new'],
    ['/campaigns/email/new?from=c1', 'email-wizard-page:new'],
    ['/campaigns/email/c1/edit', 'email-wizard-page:c1'],
  ])('opens the email wizard at %s', async (path, text) => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('shows the login route without auth', () => {
    renderWithProviders(<App />, { initialEntries: ['/login'] });
    expect(screen.getByText('login-page')).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors to the login page', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText('login-page')).toBeInTheDocument();
  });

  it('mounts the global NotifyHost', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText('notify-host')).toBeInTheDocument();
  });

  it('redirects unknown routes to the dashboard', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/does-not-exist'] });
    expect(screen.getByText('welcome-page')).toBeInTheDocument();
  });

  // Leads are worked in the CRM now; a bookmark of a removed page must not land on a blank one.
  it.each(['/leads', '/leads?stage=QUALIFIED', '/leads/instagram', '/instagram-leads'])('sends the removed address %s to the dashboard', (path) => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(screen.getByText('welcome-page')).toBeInTheDocument();
  });

  it.each([
    ['/social-accounts', 'social-accounts-page'],
    ['/social/accounts', 'social-accounts-page'],
    ['/social/inbox', 'inbox-page'],
    ['/social/inbox?channel=comments&view=FLAGGED', 'inbox-page'],
    ['/social/inbox?channel=dms', 'dm-overview-page'],
    ['/social-calendar', 'social-calendar-page'],
    ['/contacts', 'contacts-page'],
    ['/notifications', 'campaigns-page:NOTIFICATION'],
    ['/app-popups', 'campaigns-page:POPUP'],
    ['/status', 'campaigns-page:STATUS'],
    ['/status?selectedtab=earlier', 'campaigns-page:STATUS?selectedtab=earlier'],
    // Occasions became a group: the apps' looks keep their tab, their look and whatever the link carried.
    ['/occasions', 'app-occasions-page'],
    ['/occasions?selectedtab=store', 'app-occasions-page?selectedtab=store'],
    ['/occasions/themes/new', 'app-theme-editor:new:/occasions/app/themes/new'],
    ['/occasions/themes/new%20year?from=mail', 'app-theme-editor:new year:/occasions/app/themes/new%20year?from=mail'],
  ])('sends the old address %s to the page that moved', (path, text) => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  // Coupons are Loyalty's and Mail Preferences Communications' now; each signs people in itself, so no token is asked here.
  it.each([
    ['/coupons/c-1?tab=uses', `${urlConfigs.loyaltyUrl}/coupons/c-1?tab=uses`, 'tok'],
    ['/coupons', `${urlConfigs.loyaltyUrl}/coupons`, ''],
    ['/campaigns/mail-preferences', `${urlConfigs.communicationsUrl}/emails/mail-preferences`, 'tok'],
    ['/campaigns/mail-preferences', `${urlConfigs.communicationsUrl}/emails/mail-preferences`, ''],
  ])('sends %s on to the console it moved to (%s)', (path, target, token) => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...globalThis.location, replace });
    if (token) setToken(token);
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(replace).toHaveBeenCalledWith(target);
    expect(screen.queryByText('login-page')).not.toBeInTheDocument();
  });

  // The OAuth callback still lands on the old address; what it carries must survive the move.
  it('keeps the query string when an old address redirects', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/social-accounts?connected=LINKEDIN&count=2'] });
    expect(screen.getByText('social-accounts-page?connected=LINKEDIN&count=2')).toBeInTheDocument();
  });
});
