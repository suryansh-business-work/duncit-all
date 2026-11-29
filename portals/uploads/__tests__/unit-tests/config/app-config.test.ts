import { describe, expect, it, vi } from 'vitest';
import { flattenCatalogue, SHELL_BUNDLE, UPLOADS_CONSOLE_CATALOGUE } from '@duncit/app-settings';

/** The module computes its roles at load time, so each case loads a fresh copy. */
async function loadConfig() {
  vi.resetModules();
  return import('../../../src/config/app-config');
}

const SHELL = flattenCatalogue(SHELL_BUNDLE);

describe('Uploads app config', () => {
  it('is the uploads console, with its own token and colour-mode keys', async () => {
    const { appConfig } = await loadConfig();
    expect(appConfig.key).toBe('uploads');
    expect(appConfig.tokenKey).toBe('uploads_token');
    expect(appConfig.colorModeKey).toBe('uploads_color_mode');
  });

  it('lets uploads managers and tech managers in by default', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', '');
    const { appConfig } = await loadConfig();
    expect(appConfig.requiredRoles).toEqual(['UPLOADS_MANAGER', 'TECH_MANAGER']);
  });

  it('takes its roles from VITE_REQUIRED_ROLES when the build sets them', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'UPLOADS_MANAGER');
    const { appConfig } = await loadConfig();
    expect(appConfig.requiredRoles).toEqual(['UPLOADS_MANAGER']);
  });

  it('lets only a super admin and an uploads manager write', async () => {
    const { writerRoles } = await loadConfig();
    expect(writerRoles).toEqual(['SUPER_ADMIN', 'UPLOADS_MANAGER']);
  });

  it('lists every screen, with the three Upload Settings pages grouped', async () => {
    const { appConfig } = await loadConfig();
    expect(appConfig.nav.map((item) => item.to ?? item.labelKey)).toEqual([
      '/',
      '/files',
      '/upload',
      '/organizer',
      'shell.nav.uploadSettings',
    ]);
    expect(appConfig.nav[4].children?.map((item) => item.to)).toEqual(['/settings/portals', '/settings/mobile', '/settings/mweb']);
  });

  it('names every nav entry and the login card with a shipped key', async () => {
    const { appConfig } = await loadConfig();
    const keys = [
      appConfig.taglineKey,
      appConfig.promoTitleKey,
      appConfig.promoTextKey,
      ...appConfig.nav.flatMap((item) => [item.labelKey, ...(item.children ?? []).map((child) => child.labelKey)]),
    ];
    for (const key of keys) expect(SHELL[key as string], key).toBeTruthy();
  });

  it('ships the copy of the screens that moved in, under their old keys', () => {
    const shipped = flattenCatalogue(UPLOADS_CONSOLE_CATALOGUE);
    expect(shipped['uploads.dashboard.title']).toBe('Uploads dashboard');
    expect(shipped['admin.uploads.portalsTitle']).toBe('Portals Upload Setting');
    expect(shipped['admin.categories.iconWidth']).toBeTruthy();
    expect(shipped['tech.mediaOrganizer.title']).toBe('Media Organizer');
  });
});
