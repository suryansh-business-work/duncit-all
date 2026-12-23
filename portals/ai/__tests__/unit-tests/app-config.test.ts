import { afterEach, describe, expect, it, vi } from 'vitest';
import { appConfig } from '../../src/config/app-config';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Duncit AI app config', () => {
  it('declares the expected identity', () => {
    expect(appConfig.key).toBe('ai');
    expect(appConfig.name).toBe('AI');
    expect(appConfig.fullName).toBe('Duncit AI');
    expect(appConfig.tokenKey).toBe('ai_token');
    expect(appConfig.colorModeKey).toBe('ai_color_mode');
  });

  it('gates on the AI_MANAGER role by default', () => {
    expect(appConfig.requiredRoles).toEqual(['AI_MANAGER']);
  });

  it('falls back to the default login image when none is configured', () => {
    // VITE_LOGIN_IMAGE is unset in the test env, so the literal fallback is used.
    expect(appConfig.loginImage).toContain('pexels.com');
  });

  it('lists Dashboard, the groups and the AI Note Taker, in that order', () => {
    expect(appConfig.nav.map((n) => n.label)).toEqual([
      'Dashboard',
      'Usage & Limits',
      'AI Library',
      'AI Features',
      'AI Note Taker',
      'OpenAI',
      'AI Monitoring',
      'Ask Duncit',
      'Ask Duncit Logs',
      'Ask Duncit Access',
      'Automation',
    ]);
  });

  it('has no Reel Studio entry, since the studio lives in the Marketing console', () => {
    // The old /reels address stays routed to a "moved" notice for bookmarks,
    // but the sidebar must not send anyone there.
    const entries = appConfig.nav.flatMap((n) => [n, ...(n.children ?? [])]);
    expect(entries.some((n) => n.labelKey === 'shell.nav.reelStudio')).toBe(false);
    expect(entries.some((n) => n.to?.startsWith('/reels'))).toBe(false);
  });

  it('gives every leaf a route and every group children instead', () => {
    // A group with a `to` would swallow the click that should open it, and a
    // leaf without one renders as dead chrome.
    const leaves = appConfig.nav.filter((n) => !n.children);
    const groups = appConfig.nav.filter((n) => n.children);

    expect(leaves.map((n) => n.to)).toEqual(['/', '/notetaker']);
    expect(groups.every((n) => n.to === undefined)).toBe(true);
    expect(groups.flatMap((n) => n.children!.map((c) => c.to))).toEqual([
      '/limits',
      '/limits/people',
      '/limits/apps',
      '/limits/history',
      '/limits/subscriptions',
      '/limits/requests',
      '/limits/settings',
      '/library/dashboard',
      '/library',
      '/ai-features/dashboard',
      '/ai-features',
      '/openai',
      '/openai/logs',
      '/monitoring',
      '/monitoring/settings',
      '/ask-duncit',
      '/ask-duncit/context',
      '/ask-duncit/knowledge',
      '/ask-duncit/prompts',
      '/ask-duncit/models',
      '/ask-duncit/feedback',
      '/ask-duncit/cost',
      '/ask-duncit/flags',
      '/ask-duncit/logs',
      '/ask-duncit/live',
      '/ask-duncit/out-of-context',
      '/ask-duncit/violations',
      '/ask-duncit/users',
      '/ask-duncit/tools',
      '/ask-duncit/guard',
      '/ask-duncit/control-center',
      '/automation/email',
    ]);
  });

  it('has no WhatsApp automation entry, since bots live in the Agents portal', () => {
    // /automation/whatsapp stays routed, to send old links to the Agents portal.
    const entries = appConfig.nav.flatMap((n) => [n, ...(n.children ?? [])]);
    expect(entries.some((n) => n.to === '/automation/whatsapp')).toBe(false);
    expect(entries.find((n) => n.labelKey === 'shell.nav.automation')?.children?.map((n) => n.to)).toEqual(['/automation/email']);
  });

  it('opens on the Dashboard at /, with no Welcome entry left', () => {
    const [home] = appConfig.nav;
    expect(home).toMatchObject({ label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' });
    const entries = appConfig.nav.flatMap((n) => [n, ...(n.children ?? [])]);
    expect(entries.some((n) => n.labelKey === 'shell.nav.welcome')).toBe(false);
  });

  it('gives AI Library and AI Features each a Dashboard and their own list, after the home Dashboard and the limits', () => {
    const [, , library, features] = appConfig.nav;
    expect(library).toMatchObject({ label: 'AI Library', labelKey: 'shell.nav.aiLibrary', icon: 'library' });
    expect(library.children?.map((c) => [c.labelKey, c.to])).toEqual([
      ['shell.nav.dashboard', '/library/dashboard'],
      ['shell.nav.library', '/library'],
    ]);
    expect(features).toMatchObject({ label: 'AI Features', labelKey: 'shell.nav.aiFeatures', icon: 'tune' });
    expect(features.children?.map((c) => [c.labelKey, c.to])).toEqual([
      ['shell.nav.dashboard', '/ai-features/dashboard'],
      ['shell.nav.features', '/ai-features'],
    ]);
  });

  it('names a localization key beside every label', () => {
    // Rule 38: the label is the fallback, the key is what the shell renders.
    const entries = appConfig.nav.flatMap((n) => [n, ...(n.children ?? [])]);
    expect(entries.every((n) => !!n.labelKey)).toBe(true);
  });

  it('honours VITE_REQUIRED_ROLES and VITE_LOGIN_IMAGE when provided', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'AI_USER, SUPER_ADMIN');
    vi.stubEnv('VITE_LOGIN_IMAGE', 'https://cdn.example.com/login.png');
    vi.resetModules();
    const mod = await import('../../src/config/app-config');
    expect(mod.appConfig.requiredRoles).toEqual(['AI_USER', 'SUPER_ADMIN']);
    expect(mod.appConfig.loginImage).toBe('https://cdn.example.com/login.png');
  });
});
