import { describe, expect, it, vi } from 'vitest';
import { flattenCatalogue, SHELL_BUNDLE } from '@duncit/app-settings';

/** The module computes its roles at load time, so each case loads a fresh copy. */
async function loadConfig() {
  vi.resetModules();
  return (await import('../../../src/config/app-config')).appConfig;
}

const SHELL = flattenCatalogue(SHELL_BUNDLE);

describe('Engagement app config', () => {
  it('is the engagement console, with its own token and colour-mode keys', async () => {
    const config = await loadConfig();
    expect(config.key).toBe('engagement');
    expect(config.tokenKey).toBe('engagement_token');
    expect(config.colorModeKey).toBe('engagement_color_mode');
  });

  it('lets only engagement managers in by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    expect((await loadConfig()).requiredRoles).toEqual(['ENGAGEMENT_MANAGER']);
  });

  it('takes its roles from VITE_REQUIRED_ROLES when the build sets them', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'ENGAGEMENT_MANAGER,TECH_MANAGER');
    expect((await loadConfig()).requiredRoles).toEqual(['ENGAGEMENT_MANAGER', 'TECH_MANAGER']);
  });

  it('shows its own login photo unless the build names another', async () => {
    vi.stubEnv('VITE_LOGIN_IMAGE', '');
    expect((await loadConfig()).loginImage).toContain('images.pexels.com/photos/3184418/');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://example.com/login.jpg');
    expect((await loadConfig()).loginImage).toBe('https://example.com/login.jpg');
  });

  it('has the dashboard, the partner list and its settings, and lists no modules', async () => {
    const config = await loadConfig();
    expect(config.nav.map((item) => item.to)).toEqual(['/', '/partners', '/settings']);
    expect(config.modules).toEqual([]);
  });

  it('ships the same copy as its fallback for every key it names', async () => {
    const config = await loadConfig();
    expect(SHELL[config.taglineKey]).toBe(config.tagline);
    expect(SHELL[config.promoTitleKey]).toBe(config.promoTitle);
    expect(SHELL[config.promoTextKey]).toBe(config.promoText);
    for (const item of config.nav) expect(SHELL[item.labelKey]).toBe(item.label);
  });
});
