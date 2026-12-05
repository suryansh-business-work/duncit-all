import { describe, expect, it } from 'vitest';
import { AGENTS_BUNDLE, AI_BUNDLE, CRM_WA_GEN_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { agentsFallback } from '../../../src/i18n';

describe('agentsFallback', () => {
  const fallback = agentsFallback();
  const keys = Object.keys(fallback);

  it('ships every key of the Agents bundle with its own words', () => {
    const own = flattenCatalogue(AGENTS_BUNDLE);
    expect(Object.keys(own).length).toBeGreaterThan(0);
    for (const [key, text] of Object.entries(own)) expect(fallback[key]).toBe(text);
    expect(fallback['agents.whatsappBots.tabs.bots']).toBe('Bots');
  });

  it('layers in the automation builder copy and the WhatsApp linking steps it shares', () => {
    const ai = flattenCatalogue(AI_BUNDLE);
    const wa = flattenCatalogue(CRM_WA_GEN_BUNDLE);
    expect(fallback['ai.automation.status.ACTIVE']).toBe(ai['ai.automation.status.ACTIVE']);
    expect(fallback['crmWaGen.accounts.withQr']).toBe(wa['crmWaGen.accounts.withQr']);
    expect(keys.filter((key) => key.startsWith('ai.automation.'))).toHaveLength(Object.keys(ai).filter((key) => key.startsWith('ai.automation.')).length);
  });

  it('leaves out the rest of those bundles', () => {
    const outside = keys.filter((key) => !key.startsWith('agents.') && !key.startsWith('ai.automation.') && !key.startsWith('crmWaGen.accounts.'));
    expect(outside).toEqual([]);
    expect(Object.keys(flattenCatalogue(AI_BUNDLE)).some((key) => !key.startsWith('ai.automation.'))).toBe(true);
  });
});
