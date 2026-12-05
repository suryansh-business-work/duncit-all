import { describe, expect, it, vi } from 'vitest';
import { flattenCatalogue, SHELL_BUNDLE } from '@duncit/app-settings';

/** The module computes its roles at load time, so each case loads a fresh copy. */
async function loadConfig() {
  vi.resetModules();
  return (await import('../../../src/config/app-config')).appConfig;
}

const SHELL = flattenCatalogue(SHELL_BUNDLE);

describe('Agents app config', () => {
  it('is the agents console, with its own token and colour-mode keys', async () => {
    const config = await loadConfig();
    expect(config.key).toBe('agents');
    expect(config.tokenKey).toBe('agents_token');
    expect(config.colorModeKey).toBe('agents_color_mode');
  });

  it('lets only agents managers in by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    expect((await loadConfig()).requiredRoles).toEqual(['AGENTS_MANAGER']);
  });

  it('takes its roles from VITE_REQUIRED_ROLES when the build sets them', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'AGENTS_MANAGER,TECH_MANAGER');
    expect((await loadConfig()).requiredRoles).toEqual(['AGENTS_MANAGER', 'TECH_MANAGER']);
  });

  it('shows its own login photo unless the build names another', async () => {
    vi.stubEnv('VITE_LOGIN_IMAGE', '');
    expect((await loadConfig()).loginImage).toContain('images.pexels.com/photos/1181311/');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://example.com/login.jpg');
    expect((await loadConfig()).loginImage).toBe('https://example.com/login.jpg');
  });

  it('opens on the club automation dashboard, with its message log and the WhatsApp bot sections beside it, and lists no modules', async () => {
    const config = await loadConfig();
    expect(config.nav.map((item) => item.to)).toEqual(['/', '/messages', undefined]);
    const bots = config.nav[2];
    expect(bots.labelKey).toBe('shell.nav.whatsappBots');
    expect(bots.children?.map((item) => item.to)).toEqual(['/whatsapp/aisensy', '/whatsapp/openwa']);
    expect(config.modules).toEqual([]);
  });

  it('ships the same copy as its fallback for every key it names', async () => {
    const config = await loadConfig();
    expect(SHELL[config.taglineKey]).toBe(config.tagline);
    expect(SHELL[config.promoTitleKey]).toBe(config.promoTitle);
    expect(SHELL[config.promoTextKey]).toBe(config.promoText);
    const items = config.nav.flatMap((item) => [item, ...(item.children ?? [])]);
    expect(items).toHaveLength(5);
    for (const item of items) expect(SHELL[item.labelKey]).toBe(item.label);
  });
});
