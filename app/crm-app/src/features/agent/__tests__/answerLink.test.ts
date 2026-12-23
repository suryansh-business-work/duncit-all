import { CRM_NAV, type NavItem } from '@/navigation/crmNav';
import { answerTarget } from '../answerLink';
import type { AskBotLink } from '../useAskBot';
import { keyed } from '../keyed';
import { crmScreenFor } from '../crmPaths';

/** Where a CRM portal page or an Ask Bot link opens from this app. */

const nav = { navigate: jest.fn() };
const opens = (path: string) => {
  nav.navigate.mockClear();
  crmScreenFor(path)?.(nav as never);
  return nav.navigate.mock.calls[0];
};
const leaves = (items: readonly NavItem[]): NavItem[] =>
  items.flatMap((item) => (item.children ? leaves(item.children) : [item]));

describe('crmScreenFor', () => {
  it('has a screen for every page the app’s sidebar twin names', () => {
    // As many portal pages as sidebar pages: a page added to one belongs in the other.
    const paths = [
      '/',
      '/venue-leads',
      '/host-leads',
      '/ecomm-leads',
      '/creator-leads',
      '/community-leads',
      '/lead-research',
      '/lead-quality/analytics',
      '/leads-dashboard',
      '/leads-funnel',
      '/settings/lead-quality',
      '/settings/lead-stages',
      '/user-leads',
      '/tools/whatsapp',
      '/tools/whatsapp-groups',
      '/tools/email-verifier',
      '/tools/move-leads',
      '/reminders',
      '/notetaker',
      '/data/services-offered',
      '/data/venues/amenities',
      '/data/venues/event-suitability',
      '/email-templates',
      '/email-templates/settings',
      '/call-prompts',
      '/call-workflows',
      '/settings/dynamic-fields',
    ];
    expect(paths).toHaveLength(leaves(CRM_NAV).length);
    for (const path of paths) expect(crmScreenFor(path)).not.toBeNull();
  });

  it('opens each kind’s list, its editor, a tab, a managed list or the account', () => {
    expect(opens('/ecomm-leads')).toEqual(['LeadList', { kind: 'ECOMM_LEAD' }]);
    expect(opens('/creator-leads/new')).toEqual(['LeadEditor', { kind: 'CREATOR_LEAD' }]);
    expect(opens('/venue-leads/services')).toEqual(['ServicesOffered']);
    expect(opens('/reminders')).toEqual(['Tabs', { screen: 'Reminders' }]);
    expect(opens('/data/venues/event-suitability')).toEqual([
      'ManagedOptions',
      { group: 'EVENT_SUITABILITY' },
    ]);
    expect(opens('/data/venues/amenities')).toEqual(['ManagedOptions', { group: 'AMENITY' }]);
    expect(opens('/profile')).toEqual(['Profile']);
    expect(opens('/download-app')).toEqual(['Settings']);
    expect(opens('/download-app/settings')).toEqual(['Settings']);
  });

  it('opens Dynamic Content, a new workflow and one workflow by its id', () => {
    expect(opens('/call-workflows')).toEqual(['CallWorkflows']);
    expect(opens('/call-workflows/new')).toEqual(['CallWorkflowEditor', {}]);
    expect(opens('/call-workflows/w1')).toEqual(['CallWorkflowEditor', { id: 'w1' }]);
    expect(crmScreenFor('/call-workflows/')).toBeNull();
  });

  it('opens the Note Taker and one of its meetings by its id', () => {
    expect(opens('/notetaker')).toEqual(['Notetaker']);
    expect(opens('/notetaker/m7')).toEqual(['NotetakerMeeting', { id: 'm7' }]);
    expect(crmScreenFor('/notetaker/')).toBeNull();
  });

  it('opens the screen each of the other pages is the twin of', () => {
    const screens = {
      '/': 'Dashboard',
      '/lead-research': 'LeadResearch',
      '/lead-quality/analytics': 'QualityAnalytics',
      '/settings/lead-quality': 'LeadQualitySettings',
      '/leads-funnel': 'LeadsFunnel',
      '/settings/lead-stages': 'LeadStages',
      '/user-leads': 'UserLeads',
      '/tools/whatsapp': 'WhatsAppGenerator',
      '/tools/whatsapp-groups': 'WaGroups',
      '/tools/email-verifier': 'EmailVerifier',
      '/tools/move-leads': 'MoveLeads',
      '/data/services-offered': 'ServicesOffered',
      '/email-templates': 'EmailTemplates',
      '/email-templates/settings': 'EmailTemplateSettings',
      '/call-prompts': 'CallPrompts',
      '/settings/dynamic-fields': 'DynamicFields',
    };
    for (const [path, screen] of Object.entries(screens)) expect(opens(path)).toEqual([screen]);
  });

  it('has none for a page the app does not have', () => {
    expect(crmScreenFor('/venue-leads/import')).toBeNull();
    expect(crmScreenFor('/somewhere/new')).toBeNull();
    expect(crmScreenFor('')).toBeNull();
  });
});

describe('answerTarget', () => {
  const link = (over: Partial<AskBotLink> = {}): AskBotLink => ({
    surface_key: 'tech',
    surface_name: 'Tech',
    label: 'Builds',
    path: '/builds',
    url: 'https://tech.duncit.com/builds',
    has_access: true,
    ...over,
  });
  const PRODUCTION = 'https://server.duncit.com';
  const STAGING = 'https://staging.server.duncit.com';

  it('opens another console in the browser, on the stack this app talks to', () => {
    expect(answerTarget(link(), PRODUCTION)).toEqual({
      type: 'browser',
      url: 'https://tech.duncit.com/builds',
    });
    expect(answerTarget(link(), STAGING)).toEqual({
      type: 'browser',
      url: 'https://staging.tech.duncit.com/builds',
    });
    expect(answerTarget(link({ url: 'https://staging.tech.duncit.com/builds' }), STAGING)).toEqual({
      type: 'browser',
      url: 'https://staging.tech.duncit.com/builds',
    });
  });

  it('opens a CRM page in the app, or in the browser when the app has no screen for it', () => {
    const crm = {
      surface_key: 'crm',
      path: '/tools/move-leads',
      url: 'https://crm.duncit.com/tools/move-leads',
    };
    expect(answerTarget(link(crm), PRODUCTION).type).toBe('screen');
    expect(
      answerTarget(
        link({ ...crm, path: '/unknown', url: 'https://crm.duncit.com/unknown' }),
        PRODUCTION,
      ),
    ).toEqual({ type: 'browser', url: 'https://crm.duncit.com/unknown' });
    // The same path in another console is that console's page.
    expect(answerTarget(link({ path: '/reminders' }), PRODUCTION).type).toBe('browser');
  });

  it('is not a link without access, without an address, or to a developer’s own machine', () => {
    expect(answerTarget(link({ has_access: false })).type).toBe('noAccess');
    expect(answerTarget(link({ url: '' })).type).toBe('noAddress');
    expect(answerTarget(link({ url: 'http://localhost:2009/builds' })).type).toBe('noAddress');
  });
});

describe('keyed', () => {
  it('keys each part by its text, and numbers the ones that are alike', () => {
    expect(keyed(['a', 'b', 'a'], (text) => text)).toEqual([
      { key: 'a#1', item: 'a' },
      { key: 'b#1', item: 'b' },
      { key: 'a#2', item: 'a' },
    ]);
  });
});
