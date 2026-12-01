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
  it('opens on its entries, with the platform modules under Infrastructure', async () => {
    const { appConfig } = await import('../../src/config/app-config');
    expect(appConfig.nav.map((item) => item.label)).toEqual(['Infrastructure', 'Environment Variables', 'App Web Simulator', 'Speech Intelligence', 'Mobile Applications']);
    const infrastructure = appConfig.nav.find((item) => item.label === 'Infrastructure');
    const kept = infrastructure && 'children' in infrastructure ? infrastructure.children.map((child) => child.label) : [];
    expect(kept).toEqual([
      'Maintenance', 'Feature Flags', 'Authentication', 'Table API', 'Server', 'Database', 'Domain', 'Security', 'Rate Limiting', 'Status Reports', 'Account Deletions', 'Package Documentation', 'Package Updates',
    ]);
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
      ['Duncit', '/mobile-apps/duncit', 'Public application'],
      ['Duncit CRM', '/mobile-apps/duncit-crm', 'Organization only'],
    ]);
  });
});

describe('the Security group in the sidebar', () => {
  it('links the two verification pages beside SSL and Cloudflare, each named by a shipped translation key', async () => {
    const { SHELL_BUNDLE, flattenCatalogue } = await import('@duncit/app-settings');
    const { appConfig } = await import('../../src/config/app-config');
    const shipped = flattenCatalogue(SHELL_BUNDLE);
    const infrastructure = appConfig.nav.find((item) => item.label === 'Infrastructure');
    const modules = infrastructure && 'children' in infrastructure ? infrastructure.children : [];
    const security = modules.find((item) => item.labelKey === 'shell.nav.security');
    const children = security && 'children' in security ? security.children : [];

    expect(children.map((child) => child.to)).toEqual([
      '/security/ssl',
      '/security/cloudflare',
      '/security/login-verifications',
      '/security/verification-requests',
    ]);
    for (const child of children.slice(2)) {
      // The English label stays beside its key, and both say the same thing.
      expect(shipped[child.labelKey]).toBe(child.label);
    }
  });
});
