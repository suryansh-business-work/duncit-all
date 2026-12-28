import { afterEach, describe, expect, it, vi } from 'vitest';
// Preload the module graph (@duncit/shell is heavy) during collection so the
// dynamic re-imports below only re-evaluate cached transforms.
import '../../src/config/app-config';

describe('appConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('uses the default required role and login image when env vars are unset', async () => {
    vi.resetModules();
    const { appConfig } = await import('../../src/config/app-config');
    expect(appConfig.key).toBe('tech');
    expect(appConfig.requiredRoles).toEqual(['TECH_MANAGER', 'SIMULATOR_USER']);
    expect(appConfig.loginImage).toMatch(/pexels/);
  });

  it('honours VITE_REQUIRED_ROLES and VITE_LOGIN_IMAGE overrides', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'ALPHA, BETA ,');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://img.test/x.png');
    vi.resetModules();
    const { appConfig } = await import('../../src/config/app-config');
    expect(appConfig.requiredRoles).toEqual(['ALPHA', 'BETA']);
    expect(appConfig.loginImage).toBe('https://img.test/x.png');
  });
});

describe('the sidebar', () => {
  it('groups the platform modules by the job being done, each page listed once', async () => {
    const { appConfig } = await import('../../src/config/app-config');
    expect(appConfig.nav.map((item) => [item.label, 'children' in item ? item.children.map((child) => child.label) : []]).slice(0, 6)).toEqual([
      ['Environment Variables', []],
      ['Platform Controls', ['Maintenance', 'Feature Flags', 'Rate Limiting', 'Table API']],
      ['Infrastructure', ['Runtime Health', 'Search Engine', 'Notetaker', 'Server', 'Database', 'Domain']],
      ['Security', ['Authentication', 'SSL', 'Cloudflare', 'Login verifications', 'Verification requests']],
      ['User Requests', ['Status Reports', 'Account Deletions']],
      ['Packages', ['Package Documentation', 'Package Updates']],
    ]);
    expect(appConfig.nav.slice(6).map((item) => item.label)).toEqual(['Mobile Applications', 'App Web Simulator', 'Speech Intelligence', 'OpenWA']);
    const paths = JSON.stringify(appConfig.nav).match(/"to":"[^"]+"/g) ?? [];
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('names every group with a shipped translation key', async () => {
    const { SHELL_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const { appConfig } = await import('../../src/config/app-config');
    const shipped = flattenCatalogue(SHELL_BUNDLE);
    const named = appConfig.nav.filter((item) => item.labelKey.startsWith('shell.nav.'));
    expect(named.map((item) => shipped[item.labelKey])).toEqual(named.map((item) => item.label));
    expect(named.map((item) => item.label)).toEqual(expect.arrayContaining(['Platform Controls', 'Security', 'User Requests', 'Packages']));
  });

  it('no longer lists Google Analytics (Analytics) or MSG91 OTP Logs (Communications)', async () => {
    const { appConfig } = await import('../../src/config/app-config');
    const listed = JSON.stringify(appConfig.nav);
    expect(listed).not.toContain('/google-analytics');
    expect(listed).not.toContain('/msg91-otp');
  });

  it('has one entry per mobile application, saying who each is for', async () => {
    const { appConfig } = await import('../../src/config/app-config');
    const mobile = appConfig.nav.find((item) => item.label === 'Mobile Applications');
    const children = mobile && 'children' in mobile ? mobile.children : [];
    expect(children.map((child) => [child.label, child.to, 'caption' in child ? child.caption : undefined])).toEqual([
      ['Overview', '/mobile-apps', undefined],
      ['Status', '/mobile-apps/status', undefined],
      ['Duncit', '/mobile-apps/duncit', 'Public application'],
      ['Duncit CRM', '/mobile-apps/duncit-crm', 'Organization only'],
      ['Venue Studio', '/mobile-apps/venue-studio', 'Public application'],
      ['Host Studio', '/mobile-apps/host-studio', 'Public application'],
      ['Club Admin Studio', '/mobile-apps/club-studio', 'Public application'],
      ['Brand Studio', '/mobile-apps/brand-studio', 'Public application'],
      ['Gig Jobs', '/mobile-apps/gig-jobs', 'Public application'],
    ]);
    // Each entry's English fallback is the copy its key ships with.
    const { TECH_MOBILE_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const shipped = flattenCatalogue(TECH_MOBILE_BUNDLE);
    const apps = children.slice(2);
    expect(apps.map((child) => shipped[child.labelKey])).toEqual(apps.map((child) => child.label));
  });
});

describe('the OpenWA group in the sidebar', () => {
  it('lists the eight gateway pages, each named by its shipped openwa.* key', async () => {
    const { OPENWA_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const { appConfig } = await import('../../src/config/app-config');
    const shipped = flattenCatalogue(OPENWA_BUNDLE);
    const openwa = appConfig.nav.find((item) => item.labelKey === 'openwa.nav.title');
    const children = openwa && 'children' in openwa ? openwa.children : [];
    expect(shipped['openwa.nav.title']).toBe(openwa?.label);
    expect(children.map((child) => child.to)).toEqual([
      '/openwa',
      '/openwa/chats',
      '/openwa/events',
      '/openwa/coverage',
      '/openwa/run',
      '/openwa/analytics',
      '/openwa/audit',
      '/openwa/settings',
    ]);
    expect(children.map((child) => shipped[child.labelKey])).toEqual(children.map((child) => child.label));
  });
});

describe('the Security group in the sidebar', () => {
  it('links the two verification pages beside SSL and Cloudflare, each named by a shipped translation key', async () => {
    const { SHELL_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const { appConfig } = await import('../../src/config/app-config');
    const shipped = flattenCatalogue(SHELL_BUNDLE);
    const security = appConfig.nav.find((item) => item.labelKey === 'shell.nav.security');
    const children = security && 'children' in security ? security.children : [];

    expect(children.map((child) => child.to)).toEqual([
      '/authentication',
      '/security/ssl',
      '/security/cloudflare',
      '/security/login-verifications',
      '/security/verification-requests',
    ]);
    for (const child of children.slice(3)) {
      // The English label stays beside its key, and both say the same thing.
      expect(shipped[child.labelKey]).toBe(child.label);
    }
  });
});
