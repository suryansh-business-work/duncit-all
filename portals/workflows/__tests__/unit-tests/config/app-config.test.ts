import { describe, expect, it, vi } from 'vitest';
import { flattenCatalogue, SHELL_BUNDLE } from '@duncit/app-settings';

/** The module computes its roles at load time, so each case loads a fresh copy. */
async function loadConfig() {
  vi.resetModules();
  return (await import('../../../src/config/app-config')).appConfig;
}

const SHELL = flattenCatalogue(SHELL_BUNDLE);

describe('Workflows app config', () => {
  it('is the workflows console, with its own token and colour-mode keys', async () => {
    const config = await loadConfig();
    expect(config.key).toBe('workflows');
    expect(config.tokenKey).toBe('workflows_token');
    expect(config.colorModeKey).toBe('workflows_color_mode');
  });

  it('lets only workflows managers in by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    expect((await loadConfig()).requiredRoles).toEqual(['WORKFLOWS_MANAGER']);
  });

  it('takes its roles from VITE_REQUIRED_ROLES when the build sets them', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'WORKFLOWS_MANAGER,TECH_MANAGER');
    expect((await loadConfig()).requiredRoles).toEqual(['WORKFLOWS_MANAGER', 'TECH_MANAGER']);
  });

  it('shows its own login photo unless the build names another', async () => {
    vi.stubEnv('VITE_LOGIN_IMAGE', '');
    expect((await loadConfig()).loginImage).toContain('images.pexels.com/photos/1181311/');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://example.com/login.jpg');
    expect((await loadConfig()).loginImage).toBe('https://example.com/login.jpg');
  });

  it('lists its screens in the sidebar, the dashboard first', async () => {
    const config = await loadConfig();
    expect(config.nav.map((item) => item.to)).toEqual(['/', '/workflows', '/runs', '/scheduler', '/approvals', '/decisions', '/settings']);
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
