import { describe, expect, it, vi } from 'vitest';
import type { AppNavItem } from '@duncit/shell';
import { appConfig } from './app-config';
import { MARKETING_NAV, buildNav } from './nav';

/** Every destination in a tree, however deep the groups go. */
const destinations = (items: readonly AppNavItem[]): string[] =>
  items.flatMap((item) => [...(item.to ? [item.to] : []), ...destinations(item.children ?? [])]);

const groups = (items: readonly AppNavItem[]): AppNavItem[] => items.filter((item) => (item.children ?? []).length > 0);

describe('Duncit Marketing app config', () => {
  it('declares the expected identity', () => {
    expect(appConfig.key).toBe('marketing');
    expect(appConfig.name).toBe('Marketing');
    expect(appConfig.fullName).toBe('Duncit Marketing');
    expect(appConfig.tokenKey).toBe('marketing_token');
  });

  it('gates on the MARKETING_MANAGER role by default', () => {
    expect(appConfig.requiredRoles).toContain('MARKETING_MANAGER');
    expect(appConfig.requiredRoles).toContain('MARKETING_EDITOR');
  });

  it('wears the brand red as its accent', () => {
    expect(appConfig.accent).toMatchObject({ main: '#f82c2e' });
  });

  it('ships the manager sidebar as its nav', () => {
    expect(appConfig.nav).toEqual([...MARKETING_NAV]);
  });
});

describe('Marketing sidebar', () => {
  it('reaches every page, under the section that owns it', () => {
    expect(destinations(MARKETING_NAV)).toEqual([
      '/',
      '/tasks',
      '/approvals',
      '/activity',
      '/dms',
      '/dms/instagram',
      '/dms/facebook',
      '/dms/x',
      '/dms/comments',
      '/dms/followers',
      '/dms/automation',
      '/publish/calendar',
      '/publish/pod-promos',
      '/studio/reels',
      '/create/video-generation',
      '/studio/banners',
      '/studio/media',
      '/studio/google-drive',
      '/outreach/sequences',
      '/automation/agents',
      '/campaigns',
      '/audience',
      '/campaigns/consent',
      '/campaigns/email',
      '/campaigns/whatsapp',
      '/campaigns/app/notifications',
      '/campaigns/app/popups',
      '/campaigns/app/status',
      '/campaigns/social/instagram',
      '/campaigns/social/facebook',
      '/campaigns/social/threads',
      '/campaigns/social/youtube',
      '/campaigns/social/linkedin',
      '/campaigns/social/x',
      '/campaigns/website',
      '/campaigns/settings',
      '/competitors',
      '/competitors/all',
      '/competitors/analysis',
      '/competitors/suggestions',
      '/competitors/settings',
      '/ads-approvals',
      '/live-ads',
      '/boosts',
      '/ads-settings',
      '/short-links',
      '/external-links',
      '/analytics/overview',
      '/analytics/social',
      '/analytics/content',
      '/analytics/funnel',
      '/analytics/automation',
      '/analytics/contacts',
      '/settings/social-accounts',
      '/settings/integrations',
      '/occasions/app',
      '/occasions/website',
    ]);
  });

  it('gives Campaigns a dashboard, the audiences, one entry per channel and its settings', () => {
    const campaigns = MARKETING_NAV.find((item) => item.labelKey === 'shell.nav.campaigns');
    expect(campaigns?.children?.map((child) => [child.labelKey, child.icon])).toEqual([
      ['shell.nav.dashboard', 'dashboard'],
      ['shell.nav.audiences', 'personSearch'],
      ['shell.nav.marketingConsent', 'rule'],
      ['shell.nav.emailsCampaign', 'email'],
      ['shell.nav.whatsappCampaign', 'whatsapp'],
      ['shell.nav.appCampaign', 'installMobile'],
      ['shell.nav.socialsCampaign', 'hub'],
      ['shell.nav.websiteCampaigns', 'language'],
      ['shell.nav.campaignSettings', 'settings'],
    ]);
    const under = (key: string) => campaigns?.children?.find((child) => child.labelKey === key)?.children?.map((child) => [child.labelKey, child.icon]);
    expect(under('shell.nav.appCampaign')).toEqual([
      ['shell.nav.notifications', 'notifications'],
      ['shell.nav.appPopups', 'image'],
      ['shell.nav.customStatus', 'newspaper'],
    ]);
    expect(under('shell.nav.socialsCampaign')).toEqual([
      ['shell.nav.instagram', 'instagram'],
      ['shell.nav.facebook', 'facebook'],
      ['shell.nav.threads', 'threads'],
      ['shell.nav.youtube', 'youtube'],
      ['shell.nav.linkedin', 'linkedin'],
      ['shell.nav.x', 'x'],
    ]);
  });

  // An editor writes posts and drafts for the websites, and may read nothing else that goes out.
  it.each([
    ['MARKETING_EDITOR', ['shell.nav.socialsCampaign', 'shell.nav.websiteCampaigns']],
    ['MARKETING_READER', ['shell.nav.socialsCampaign']],
    ['CITY_ADMIN', undefined],
    ['MARKETING_MANAGER', undefined],
    ['SUPER_ADMIN', undefined],
  ])('shows %s the campaigns they work with', (role, only) => {
    const of = (nav: ReadonlyArray<AppNavItem>) => nav.find((item) => item.labelKey === 'shell.nav.campaigns');
    const all = of(MARKETING_NAV);
    expect(of(buildNav([role]))?.children?.map((child) => child.labelKey)).toEqual(only ?? all?.children?.map((child) => child.labelKey));
    // The shared list itself is never trimmed.
    expect(all?.children).toHaveLength(9);
  });

  it('gives Ads and the link tools sections of their own', () => {
    const labels = (key: string) => MARKETING_NAV.find((item) => item.labelKey === key)?.children?.map((child) => child.labelKey);
    expect(labels('shell.nav.ads')).toEqual(['shell.nav.adsApproval', 'shell.nav.liveAds', 'shell.nav.boostedPosts', 'shell.nav.adsSettings']);
    const links = MARKETING_NAV.find((item) => item.labelKey === 'shell.nav.tools')?.children?.[0];
    expect(links?.labelKey).toBe('shell.nav.links');
    expect(links?.children?.map((child) => child.labelKey)).toEqual(['shell.nav.shortLinks', 'shell.nav.externalLinks']);
  });

  it('ends with Occasions, below Settings, for every seat: the apps’ and the websites’', () => {
    const last = {
      label: 'shell.nav.occasions',
      labelKey: 'shell.nav.occasions',
      icon: 'celebration',
      children: [
        { label: 'shell.nav.appOccasions', labelKey: 'shell.nav.appOccasions', to: '/occasions/app', icon: 'installMobile' },
        { label: 'shell.nav.websiteOccasions', labelKey: 'shell.nav.websiteOccasions', to: '/occasions/website', icon: 'language' },
      ],
    };
    expect(MARKETING_NAV.at(-1)).toEqual(last);
    expect(MARKETING_NAV.at(-2)?.labelKey).toBe('shell.nav.settings');
    expect(buildNav(['MARKETING_EDITOR']).at(-1)).toEqual(last);
  });

  it('lists neither Coupons nor Mail Preferences: they are Loyalty’s and Communications’', () => {
    expect(destinations(MARKETING_NAV)).not.toContain('/coupons');
    expect(destinations(MARKETING_NAV)).not.toContain('/campaigns/mail-preferences');
  });

  it('puts Create — the reel studio, Video Generation, banners, the Media Library and Google Drive — right after Publishing, as a section of its own', () => {
    expect(MARKETING_NAV[2].labelKey).toBe('shell.nav.publishing');
    const create = MARKETING_NAV[3];
    expect(create.labelKey).toBe('shell.nav.create');
    expect(create.icon).toBe('movie');
    expect(create.children).toEqual([
      { label: 'shell.nav.reelStudio', labelKey: 'shell.nav.reelStudio', to: '/studio/reels', icon: 'movie' },
      { label: 'shell.nav.videoGeneration', labelKey: 'shell.nav.videoGeneration', to: '/create/video-generation', icon: 'videoSparkle' },
      { label: 'shell.nav.banners', labelKey: 'shell.nav.banners', to: '/studio/banners', icon: 'image' },
      { label: 'shell.nav.mediaLibrary', labelKey: 'shell.nav.mediaLibrary', to: '/studio/media', icon: 'upload' },
      { label: 'shell.nav.googleDrive', labelKey: 'shell.nav.googleDrive', to: '/studio/google-drive', icon: 'backup' },
    ]);
    // Editors make banners too, so the whole section is theirs.
    expect(buildNav(['MARKETING_EDITOR'])).toContain(create);
  });

  it('names every entry by a shared catalogue key, so the shell renders the translated label', () => {
    const walk = (items: readonly AppNavItem[]): void => {
      for (const item of items) {
        expect(item.labelKey).toMatch(/^shell\.nav\.[a-zA-Z]+$/);
        expect(item.label).toBe(item.labelKey);
        walk(item.children ?? []);
      }
    };
    walk(MARKETING_NAV);
  });

  // A group header is not navigable — the sidebar ignores a parent `to`, and
  // giving one would put a dead link in the header search and breadcrumbs.
  it('leaves every group header without a route of its own', () => {
    const headers = [...groups(MARKETING_NAV), ...groups(MARKETING_NAV.flatMap((item) => item.children ?? []))];
    expect(headers.map((g) => g.labelKey)).toEqual([
      'shell.nav.overview',
      'shell.nav.directMessages',
      'shell.nav.publishing',
      'shell.nav.create',
      'shell.nav.outreach',
      'shell.nav.automation',
      'shell.nav.campaigns',
      'shell.nav.competitors',
      'shell.nav.ads',
      'shell.nav.tools',
      'shell.nav.analytics',
      'shell.nav.settings',
      'shell.nav.occasions',
      'shell.nav.appCampaign',
      'shell.nav.socialsCampaign',
      'shell.nav.links',
    ]);
    for (const header of headers) expect(header.to).toBeUndefined();
  });

  it('has no Leads section: leads are worked in the CRM portal', () => {
    expect(MARKETING_NAV.map((item) => item.labelKey)).not.toContain('shell.nav.leads');
    expect(destinations(MARKETING_NAV).filter((to) => to.startsWith('/leads'))).toEqual([]);
  });

  it('puts Outreach — the sequences — right after Create, open to every seat', () => {
    const outreach = MARKETING_NAV[4];
    expect(MARKETING_NAV[3].labelKey).toBe('shell.nav.create');
    expect(outreach.labelKey).toBe('shell.nav.outreach');
    expect(outreach.icon).toBe('forum');
    expect(outreach.children).toEqual([
      { label: 'shell.nav.sequences', labelKey: 'shell.nav.sequences', to: '/outreach/sequences', icon: 'forum' },
    ]);
    // An editor reaches the page too; what they may do there is gated on the page and the server.
    expect(buildNav(['MARKETING_EDITOR'])).toContain(outreach);
  });

  it('puts Automation — the agents — right after Outreach, on the AI icon', () => {
    const automation = MARKETING_NAV[5];
    expect(MARKETING_NAV[4].labelKey).toBe('shell.nav.outreach');
    expect(automation.labelKey).toBe('shell.nav.automation');
    expect(automation.icon).toBe('ai');
    expect(automation.children).toEqual([{ label: 'shell.nav.agents', labelKey: 'shell.nav.agents', to: '/automation/agents', icon: 'ai' }]);
    // Everyone with a seat reaches the page; the page itself goes read-only for an editor.
    expect(buildNav(['MARKETING_EDITOR'])).toContain(automation);
  });

  it('shows the keys to a marketing manager or super admin, and only the social accounts to everybody else', () => {
    const settingsOf = (roles: string[]) =>
      buildNav(roles)
        .find((item) => item.labelKey === 'shell.nav.settings')
        ?.children?.map((child) => child.to);
    const all = ['/settings/social-accounts', '/settings/integrations'];
    expect(settingsOf(['MARKETING_MANAGER'])).toEqual(all);
    expect(settingsOf(['SUPER_ADMIN', 'USER'])).toEqual(all);
    expect(settingsOf(['MARKETING_EDITOR'])).toEqual(['/settings/social-accounts']);
    expect(settingsOf([])).toEqual(['/settings/social-accounts']);
  });

  it('has Direct Messages right after Overview, with a network’s chat only while it can be opened', () => {
    expect(MARKETING_NAV[1].labelKey).toBe('shell.nav.directMessages');
    const chats = (channels?: Parameters<typeof buildNav>[1]) => buildNav(['MARKETING_EDITOR'], channels)[1].children ?? [];
    // Nothing is read yet, or nobody is connected: no network is offered.
    expect(chats().map((child) => child.to)).toEqual(['/dms', '/dms/comments', '/dms/followers', '/dms/automation']);
    const open = chats([
      { platform: 'X', enabled: true, unread: 0 },
      { platform: 'INSTAGRAM', enabled: true, unread: 3 },
      { platform: 'FACEBOOK', enabled: false, unread: 9 },
    ]);
    expect(open.map((child) => child.to)).toEqual(['/dms', '/dms/instagram', '/dms/x', '/dms/comments', '/dms/followers', '/dms/automation']);
    expect(open[1].badge).toEqual({ count: 3, label: 'marketing.chats.navUnread', labelKey: 'marketing.chats.navUnread' });
    expect(open[2].badge?.count).toBe(0);
  });

  it('gives a network’s unread chats a menu: its unread list, and marking them all read', () => {
    const handlers = { markChatsRead: vi.fn(), markDeletedSeen: vi.fn() };
    const instagram = buildNav(['MARKETING_EDITOR'], [{ platform: 'INSTAGRAM', enabled: true, unread: 3 }], [], handlers)[1].children?.[1];
    expect(instagram?.menu?.map(({ key, labelKey, icon, to }) => [key, labelKey, icon, to])).toEqual([
      ['unread', 'marketing.chats.navShowUnread', 'filterList', '/dms/instagram?list=unread'],
      ['read', 'marketing.chats.navMarkAllRead', 'markEmailRead', undefined],
    ]);
    instagram?.menu?.[1].onSelect?.();
    expect(handlers.markChatsRead).toHaveBeenCalledWith('INSTAGRAM');
    expect(handlers.markDeletedSeen).not.toHaveBeenCalled();
    // Without handlers there is nothing to run: only the list is offered.
    const plain = buildNav(['MARKETING_EDITOR'], [{ platform: 'X', enabled: true, unread: 1 }])[1].children?.[1];
    expect(plain?.menu?.map((action) => action.key)).toEqual(['unread']);
  });

  it('gives a network’s deleted campaign posts a count and a menu: those campaigns listed, and all marked seen', () => {
    const handlers = { markChatsRead: vi.fn(), markDeletedSeen: vi.fn() };
    const socials = (nav: ReadonlyArray<AppNavItem>) =>
      nav.find((item) => item.labelKey === 'shell.nav.campaigns')?.children?.find((child) => child.labelKey === 'shell.nav.socialsCampaign')?.children ?? [];
    const leaves = socials(buildNav(['MARKETING_MANAGER'], [], [{ channel: 'YOUTUBE', count: 2 }], handlers));
    const youtube = leaves.find((leaf) => leaf.labelKey === 'shell.nav.youtube');
    expect(youtube?.badge).toEqual({ count: 2, label: 'marketing.campaigns.social.deleted.nav', labelKey: 'marketing.campaigns.social.deleted.nav' });
    expect(youtube?.menu?.map(({ key, labelKey, icon, to }) => [key, labelKey, icon, to])).toEqual([
      ['deleted', 'marketing.campaigns.social.deleted.navShow', 'filterList', '/campaigns/social/youtube?deleted=1'],
      ['seen', 'marketing.campaigns.social.deleted.navMarkSeen', 'doneAll', undefined],
    ]);
    youtube?.menu?.[1].onSelect?.();
    expect(handlers.markDeletedSeen).toHaveBeenCalledWith('YOUTUBE');
    // A network with nothing deleted has neither, and an editor's sidebar gets the same menu.
    expect(leaves.filter((leaf) => leaf.menu || leaf.badge).map((leaf) => leaf.labelKey)).toEqual(['shell.nav.youtube']);
    expect(socials(buildNav(['MARKETING_EDITOR'], [], [{ channel: 'X', count: 1 }])).find((leaf) => leaf.labelKey === 'shell.nav.x')?.menu?.map((action) => action.key)).toEqual(['deleted']);
  });

  it('has no Move leads tool: it is one of the CRM portal’s tools', () => {
    expect(destinations(MARKETING_NAV).filter((to) => to.startsWith('/tools'))).toEqual([]);
  });

  it('leaves Approvals out for an editor, whose sends wait on a manager, and keeps the rest of Overview', () => {
    const overviewOf = (nav: ReadonlyArray<ReturnType<typeof buildNav>[number]>) => nav.find((item) => item.labelKey === 'shell.nav.overview');
    const editorLeaves = overviewOf(buildNav(['MARKETING_EDITOR']))?.children?.map((child) => child.to);
    expect(editorLeaves).toEqual(['/', '/tasks', '/activity']);
    expect(overviewOf(buildNav(['MARKETING_MANAGER']))?.children?.map((child) => child.to)).toContain('/approvals');
    // The shared list itself is never trimmed.
    expect(overviewOf(MARKETING_NAV)?.children?.map((child) => child.to)).toContain('/approvals');
  });
});
