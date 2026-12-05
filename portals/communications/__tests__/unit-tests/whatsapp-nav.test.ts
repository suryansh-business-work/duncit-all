import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { appConfig } from '../../src/config/app-config';
import { WA_PATH, aisensyTabs, openwaTabs, pathForTab } from '../../src/pages/whatsapp-page/tabs';

const t = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() }).t;

describe('WhatsApp in the sidebar', () => {
  const group = appConfig.nav.find((item) => item.labelKey === 'shell.nav.whatsapp');

  it('is one group with OpenWA and AiSensy under it, and no page of its own', () => {
    expect(group).toBeDefined();
    expect(group).toMatchObject({ label: 'WhatsApp', icon: 'whatsapp' });
    expect(group).not.toHaveProperty('to');
    expect(group && 'children' in group ? group.children : []).toEqual([
      { label: 'OpenWA', labelKey: 'shell.nav.openwa', to: '/whatsapp/openwa', icon: 'chat' },
      { label: 'AiSensy', labelKey: 'shell.nav.aisensy', to: '/whatsapp/aisensy', icon: 'whatsapp' },
    ]);
  });

  it('points its children at the two WhatsApp pages', () => {
    const paths = group && 'children' in group ? group.children?.map((child) => child.to) : [];
    expect(paths).toEqual([WA_PATH.openwa, WA_PATH.aisensy]);
  });

  it('has a translation for every label it shows', () => {
    expect(t('shell.nav.whatsapp')).toBe('WhatsApp');
    expect(t('shell.nav.openwa')).toBe('OpenWA');
    expect(t('shell.nav.aisensy')).toBe('AiSensy');
  });

  it('no longer links to the old single page', () => {
    expect(appConfig.nav.some((item) => 'to' in item && item.to === '/whatsapp')).toBe(false);
  });
});

describe('pathForTab', () => {
  it.each(['groups', 'accounts'])('sends the OpenWA tab %s to OpenWA', (tab) => {
    expect(pathForTab(tab)).toBe('/whatsapp/openwa');
  });

  it.each(['dashboard', 'activity', 'campaigns', 'templates', 'automation', 'logs', 'delivery', 'webhooks', 'diagnostics', 'settings'])(
    'sends the AiSensy tab %s to AiSensy',
    (tab) => {
      expect(pathForTab(tab)).toBe('/whatsapp/aisensy');
    }
  );

  it.each([null, '', 'nope', 'GROUPS'])('sends %s (no tab, or one nobody offers) to AiSensy', (tab) => {
    expect(pathForTab(tab)).toBe('/whatsapp/aisensy');
  });

  it('owns every tab exactly once across the two pages', () => {
    const aisensy = aisensyTabs(t).map((item) => item.value);
    const openwa = openwaTabs(t).map((item) => item.value);
    expect(aisensy.filter((tab) => (openwa as string[]).includes(tab))).toEqual([]);
    aisensy.forEach((tab) => expect(pathForTab(tab)).toBe(WA_PATH.aisensy));
    openwa.forEach((tab) => expect(pathForTab(tab)).toBe(WA_PATH.openwa));
  });
});
