import { afterEach, describe, expect, it, vi } from 'vitest';
import { appConfig } from '../../src/config/app-config';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Duncit Support app config', () => {
  it('declares the expected identity', () => {
    expect(appConfig.key).toBe('support');
    expect(appConfig.name).toBe('Support');
    expect(appConfig.fullName).toBe('Duncit Support');
    expect(appConfig.tokenKey).toBe('support_token');
    expect(appConfig.colorModeKey).toBe('support_color_mode');
  });

  it('gates on the manager and the agent seat by default', () => {
    expect(appConfig.requiredRoles).toEqual(['SUPPORT_MANAGER', 'SUPPORT_USER']);
  });

  it('exposes the support sections in order, then where they are posted on Slack', () => {
    // A group header carries no `to` — fall back to its label so the shape of
    // the whole sidebar is readable in one line.
    const targets = appConfig.nav.map((n) => n.to ?? n.label);
    expect(targets).toEqual([
      '/',
      '/sos',
      '/callbacks',
      '/tickets',
      '/live-chat',
      'E-commerce',
      'FAQs',
      'Learnings',
      '/mail-automation',
      'Reported Problems',
      '/slack-alerts',
    ]);
    expect(appConfig.nav.find((n) => n.to === '/')?.label).toBe('Dashboard');
  });

  it('nests the E-commerce overview and item issues under one non-linking group', () => {
    const ecommerce = appConfig.nav.find((n) => n.label === 'E-commerce');
    expect(ecommerce?.to).toBeUndefined();
    expect(ecommerce?.children?.map((child) => child.to)).toEqual(['/ecommerce', '/ecommerce/issues']);
  });

  it('nests all three FAQ screens under one non-linking group', () => {
    const faqs = appConfig.nav.find((n) => n.label === 'FAQs');
    expect(faqs?.to).toBeUndefined();
    expect(faqs?.children?.map((child) => child.to)).toEqual([
      '/faqs',
      '/partners/faqs',
      '/faqs/submissions',
    ]);
    // Every child needs its own label: the sidebar keys its nodes on it, and
    // two children sharing one label would collapse into a single row.
    const labels = faqs?.children?.map((child) => child.label) ?? [];
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('nests the Learnings videos, topics, insights and settings under one non-linking group', () => {
    const learnings = appConfig.nav.find((n) => n.label === 'Learnings');
    expect(learnings?.to).toBeUndefined();
    expect(learnings?.children?.map((child) => child.to)).toEqual([
      '/learnings',
      '/learnings/topics',
      '/learnings/insights',
      '/learnings/settings',
    ]);
  });

  it('honours VITE_REQUIRED_ROLES when provided', async () => {
    vi.stubEnv('VITE_REQUIRED_ROLES', 'SUPPORT_USER, SUPER_ADMIN');
    vi.resetModules();
    const mod = await import('../../src/config/app-config');
    expect(mod.appConfig.requiredRoles).toEqual(['SUPPORT_USER', 'SUPER_ADMIN']);
  });
});
