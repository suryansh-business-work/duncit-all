import { describe, expect, it, vi } from 'vitest';
import { flattenCatalogue, SHELL_BUNDLE } from '@duncit/app-settings';

/** The module computes its roles at load time, so each case loads a fresh copy. */
async function loadConfig() {
  vi.resetModules();
  return import('../../../src/config/app-config');
}

const SHELL = flattenCatalogue(SHELL_BUNDLE);

describe('Learning app config', () => {
  it('is the learning console, with its own token and colour-mode keys', async () => {
    const { appConfig } = await loadConfig();
    expect(appConfig.key).toBe('learning');
    expect(appConfig.tokenKey).toBe('learning_token');
    expect(appConfig.colorModeKey).toBe('learning_color_mode');
  });

  it('lets in its own seat and the staff of every console with training here by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    const { appConfig, STAFF_LEARNING_ROLES } = await loadConfig();
    expect(appConfig.requiredRoles).toBe(STAFF_LEARNING_ROLES);
    expect(STAFF_LEARNING_ROLES).toEqual([
      'LEARNING_MANAGER',
      'CRM_MANAGER',
      'FINANCE_MANAGER',
      'FINANCE_USER',
      'SUPPORT_MANAGER',
      'SUPPORT_USER',
      'MARKETING_MANAGER',
      'MARKETING_EDITOR',
      'ONBOARDING_MANAGER',
      'ALL_VENUES_ACCESS',
      'ALL_HOSTS_ACCESS',
      'CITY_ADMIN',
      'ZONAL_ADMIN',
    ]);
  });

  it('takes its roles from VITE_REQUIRED_ROLES when the build sets them', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'LEARNING_MANAGER,TECH_MANAGER');
    expect((await loadConfig()).appConfig.requiredRoles).toEqual(['LEARNING_MANAGER', 'TECH_MANAGER']);
  });

  it('shows its own login photo unless the build names another', async () => {
    vi.stubEnv('VITE_LOGIN_IMAGE', '');
    expect((await loadConfig()).appConfig.loginImage).toContain('images.pexels.com/photos/5905709/');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://example.com/login.jpg');
    expect((await loadConfig()).appConfig.loginImage).toBe('https://example.com/login.jpg');
  });

  it('opens on the dashboard, its only nav entry: each console is reached from its card', async () => {
    const { appConfig } = await loadConfig();
    expect(appConfig.nav.map((item) => item.to)).toEqual(['/']);
    expect(appConfig.modules).toEqual([]);
  });

  it('ships the same copy as its fallback for every key it names', async () => {
    const { appConfig } = await loadConfig();
    expect(SHELL[appConfig.taglineKey]).toBe(appConfig.tagline);
    expect(SHELL[appConfig.promoTitleKey]).toBe(appConfig.promoTitle);
    expect(SHELL[appConfig.promoTextKey]).toBe(appConfig.promoText);
    for (const item of appConfig.nav) expect(SHELL[item.labelKey]).toBe(item.label);
  });
});
