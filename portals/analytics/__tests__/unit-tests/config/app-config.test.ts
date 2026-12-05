import { afterEach, describe, expect, it, vi } from 'vitest';

// The config reads `parseEnvRoles` and nothing else from the shell; the REAL
// function, straight from its source, keeps each re-import below cheap. The
// config is re-evaluated per case because it reads the environment at import.
vi.mock('@duncit/shell', async () => {
  const { parseEnvRoles } = await import('../../../../../packages/shell/src/lib/env-roles');
  return { parseEnvRoles };
});

const loadConfig = async () => {
  vi.resetModules();
  return (await import('../../../src/config/app-config')).appConfig;
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Analytics console app config', () => {
  it('declares its identity and storage keys', async () => {
    const appConfig = await loadConfig();
    expect(appConfig.key).toBe('analytics');
    expect(appConfig.fullName).toBe('Duncit Analytics');
    expect(appConfig.tokenKey).toBe('analytics_token');
    expect(appConfig.colorModeKey).toBe('analytics_color_mode');
  });

  it('groups its dashboards into sections, each a label over its own routes', async () => {
    const appConfig = await loadConfig();
    expect(appConfig.nav.map((group) => group.label)).toEqual([
      'Business',
      'Sales',
      'Finance',
      'Product',
      'Clickstream & Behaviour',
      'App Insights',
      'App Downloads',
      'Google Analytics',
      'Growth',
      'Support',
      'Team',
      'AI',
      'Tech',
      'Costing',
      'Security',
      'Testing',
      'Settings',
    ]);
    // A section is a heading only: it never links anywhere itself.
    appConfig.nav.forEach((group) => expect(group).not.toHaveProperty('to'));
    expect(appConfig.nav[0].children.map((item) => item.to)).toEqual([
      '/users',
      '/pods',
      '/clubs',
      '/club-admins',
      '/hosts',
      '/venues',
      '/rewards',
      '/shop',
      '/pet-store',
      '/venue-services',
      '/incentives',
      '/challenges',
      '/gig-jobs',
      '/advertising',
    ]);
  });

  it('files the product dashboards under Product', async () => {
    const appConfig = await loadConfig();
    const product = appConfig.nav.find((group) => group.label === 'Product');
    expect(product?.labelKey).toBe('shell.nav.product');
    expect(product?.children.map((item) => item.to)).toEqual([
      '/product/overview',
      '/product/screens',
      '/product/clickstream',
      '/product/funnels',
      '/product/retention',
      '/product/sessions',
      '/product/time-spent',
      '/product/users',
      '/product/events',
    ]);
  });

  it('lists every dashboard route exactly once', async () => {
    const appConfig = await loadConfig();
    const routes = appConfig.nav.flatMap((group) => group.children.map((item) => item.to));
    expect(routes).toHaveLength(82);
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes).toEqual(
      expect.arrayContaining(['/product/overview', '/app-insights', '/app-downloads', '/growth/funnel', '/support/legal', '/tech/logs', '/settings/alerts']),
    );
  });

  it('links every dashboard the console has, so none is reachable only by its address', async () => {
    const { ANALYTICS_PAGES } = await import('../../../src/pages/entity-analytics/pages');
    const appConfig = await loadConfig();
    const routes = new Set(appConfig.nav.flatMap((group) => group.children.map((item) => item.to)));
    expect(ANALYTICS_PAGES.filter((page) => !routes.has(page.path))).toEqual([]);
    expect(new Set(ANALYTICS_PAGES.map((page) => page.entity)).size).toBe(ANALYTICS_PAGES.length);
    expect(new Set(ANALYTICS_PAGES.map((page) => page.dashboardId)).size).toBe(ANALYTICS_PAGES.length);
  });

  it.each([
    ['Sales', 'analytics.nav.sales', ['/sales/leads', '/sales/outreach', '/sales/onboarding']],
    ['Finance', 'shell.nav.finance', ['/revenue', '/finance/payouts', '/finance/expenses', '/finance/payment-health']],
    ['Support', 'shell.nav.support', ['/support/desk', '/support/legal', '/support/learnings', '/support/trust-safety']],
    ['Team', 'analytics.nav.team', ['/team/hr', '/team/targets']],
    ['AI', 'shell.nav.ai', ['/tech/ai-usage', '/ai/limits', '/ai/ask-duncit', '/ai/mcp', '/ai/intel', '/ai/speech']],
    ['Security', 'shell.nav.security', ['/security/sonarqube', '/security/sign-in']],
  ])('files %s with its own dashboards', async (label, labelKey, routes) => {
    const appConfig = await loadConfig();
    const section = appConfig.nav.find((group) => group.label === label);
    expect(section?.labelKey).toBe(labelKey);
    expect(section?.children.map((item) => item.to)).toEqual(routes);
  });

  it('names the sidebar entries the console words itself the same as its bundle', async () => {
    const { ANALYTICS_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const shipped = flattenCatalogue(ANALYTICS_BUNDLE);
    const appConfig = await loadConfig();
    const own = appConfig.nav
      .flatMap((group) => [{ label: group.label, labelKey: group.labelKey }, ...group.children])
      .filter((item) => item.labelKey.startsWith('analytics.nav.'));
    expect(own).toHaveLength(31);
    for (const item of own) expect(shipped[item.labelKey]).toBe(item.label);
  });

  it('files Clickstream & Behaviour after Product, eight pages whose tabs live in the URL, worded as its bundle', async () => {
    const { ANALYTICS_CONSOLE_CATALOGUE, flattenCatalogue } = await import('@duncit/app-settings');
    const shipped = flattenCatalogue(ANALYTICS_CONSOLE_CATALOGUE);
    const appConfig = await loadConfig();
    const section = appConfig.nav.find((group) => group.label === 'Clickstream & Behaviour');
    expect(section?.labelKey).toBe('analytics.clickstream.nav.group');
    expect(shipped[section?.labelKey ?? '']).toBe('Clickstream & Behaviour');
    expect(section?.children.map((item) => item.to)).toEqual([
      '/clickstream/overview',
      '/clickstream/activity',
      '/clickstream/heatmaps',
      '/clickstream/sessions',
      '/clickstream/intelligence',
      '/clickstream/data',
      '/clickstream/configuration',
      '/clickstream/scheduler',
    ]);
    for (const item of section?.children ?? []) expect(shipped[item.labelKey]).toBe(item.label);
  });

  it('files App Insights as its own section after Product, one page whose tabs live in the URL', async () => {
    const appConfig = await loadConfig();
    const insights = appConfig.nav.find((group) => group.label === 'App Insights');
    expect(insights).toMatchObject({ labelKey: 'shell.nav.appInsights', icon: 'installMobile' });
    expect(insights?.children).toEqual([
      { label: 'Store Dashboard', labelKey: 'shell.nav.appInsightsDashboard', to: '/app-insights', icon: 'dashboard' },
    ]);
  });

  it('files App Downloads as its own section right after App Insights, one dashboard, worded as its bundle', async () => {
    const { ANALYTICS_APP_DOWNLOADS_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const shipped = flattenCatalogue(ANALYTICS_APP_DOWNLOADS_BUNDLE);
    const appConfig = await loadConfig();
    const labels = appConfig.nav.map((group) => group.label);
    expect(labels.indexOf('App Downloads')).toBe(labels.indexOf('App Insights') + 1);
    const downloads = appConfig.nav.find((group) => group.label === 'App Downloads');
    expect(downloads).toMatchObject({ labelKey: 'analytics.appDownloads.nav.group', icon: 'installMobile' });
    expect(downloads?.children).toEqual([
      { label: 'Downloads Dashboard', labelKey: 'analytics.appDownloads.nav.dashboard', to: '/app-downloads', icon: 'dashboard' },
    ]);
    expect(shipped[downloads?.labelKey ?? '']).toBe('App Downloads');
    for (const item of downloads?.children ?? []) expect(shipped[item.labelKey]).toBe(item.label);
  });

  it('files Google Analytics as its own section after App Insights, its insights first', async () => {
    const appConfig = await loadConfig();
    const google = appConfig.nav.find((group) => group.label === 'Google Analytics');
    expect(google?.labelKey).toBe('shell.nav.googleAnalytics');
    expect(google?.children.map((item) => [item.label, item.labelKey, item.to])).toEqual([
      ['Insights', 'analytics.googleAnalytics.navInsights', '/google-analytics'],
      ['Website tags', 'analytics.googleAnalytics.tagsTitle', '/google-analytics/tags'],
    ]);
  });

  it('names Google Analytics’ entries in words the console ships, the same in both', async () => {
    const { ANALYTICS_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const shipped = flattenCatalogue(ANALYTICS_BUNDLE);
    const appConfig = await loadConfig();
    const google = appConfig.nav.find((group) => group.label === 'Google Analytics');
    for (const item of google?.children ?? []) expect(shipped[item.labelKey]).toBe(item.label);
  });

  it('files Contacts under Growth, between Marketing and Communications', async () => {
    const appConfig = await loadConfig();
    const growth = appConfig.nav.find((group) => group.label === 'Growth');
    expect(growth?.children.map((item) => item.to)).toEqual([
      '/growth/funnel',
      '/growth/marketing',
      '/growth/contacts',
      '/growth/communications',
      '/growth/email-validations',
      '/growth/campaigns',
      '/growth/social',
      '/growth/content-studio',
      '/growth/website-forms',
    ]);
    expect(growth?.children[2]).toMatchObject({ label: 'Contacts', labelKey: 'shell.nav.contacts', icon: 'contacts' });
  });

  it('gates on ANALYTICS_MANAGER and ships its own login image by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    vi.stubEnv('VITE_LOGIN_IMAGE', '');
    const appConfig = await loadConfig();
    expect(appConfig.requiredRoles).toEqual(['ANALYTICS_MANAGER']);
    expect(appConfig.loginImage).toBe('https://images.pexels.com/photos/590022/pexels-photo-590022.jpeg');
  });

  it('honours the environment overrides for roles and the login image', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'ANALYTICS_MANAGER, SUPER_ADMIN');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://cdn.duncit.com/login/analytics.jpg');
    const appConfig = await loadConfig();
    expect(appConfig.requiredRoles).toEqual(['ANALYTICS_MANAGER', 'SUPER_ADMIN']);
    expect(appConfig.loginImage).toBe('https://cdn.duncit.com/login/analytics.jpg');
  });
});
