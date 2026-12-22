import { describe, expect, it } from 'vitest';
import { currentPages, otherPages } from '../src/chrome/global-search/page-match';
import { PORTAL_PAGES } from '../src/chrome/global-search/portal-pages.generated';
import { flatten, groupSections, pageSections, recordOptions } from '../src/chrome/global-search/sections';
import type { ManifestPage, PageOption, SearchGroup } from '../src/chrome/global-search/types';

describe('currentPages', () => {
  it('turns the console menu into pages of this console, with the menu path and words', () => {
    expect(currentPages([{ label: 'Stages', to: '/stages', section: 'Leads › Settings', keywords: ['pipeline'] }])).toEqual([
      { kind: 'page', id: 'here:/stages', label: 'Stages', section: 'Leads › Settings', path: '/stages', portal: null, keywords: ['pipeline'] },
    ]);
  });
});

describe('otherPages', () => {
  const manifest: ManifestPage[] = [
    { portal: 'finance', path: '/invoices', label: 'Invoices', labelKey: 'shell.nav.invoices', section: 'Money', keywords: ['bill'] },
    { portal: 'crm', path: '/leads', label: 'Leads' },
    { portal: 'secret', path: '/x', label: 'Hidden' },
  ];
  const portals = new Map([
    ['finance', { name: 'Finance', url: 'https://finance.duncit.com/' }],
    ['crm', { name: 'CRM', url: 'https://crm.duncit.com' }],
  ]);

  it('offers only consoles the person can open, other than the one they are in, with the address each opens at', () => {
    const pages = otherPages(manifest, portals, 'crm', (entry) => `T:${entry.label}`);
    expect(pages).toEqual([
      {
        kind: 'page',
        id: 'finance:/invoices',
        label: 'T:Invoices',
        section: 'Money',
        path: '/invoices',
        portal: 'finance',
        portalName: 'Finance',
        url: 'https://finance.duncit.com/invoices',
        keywords: ['bill'],
      },
    ]);
  });

  it('joins an address that has no trailing slash the same way', () => {
    expect(otherPages(manifest, portals, 'finance', (entry) => entry.label).map((p) => p.url)).toEqual(['https://crm.duncit.com/leads']);
  });
});

describe('generated PORTAL_PAGES', () => {
  it('lists pages of many consoles, each with a rooted path and a label, with no repeated address', () => {
    expect(new Set(PORTAL_PAGES.map((entry) => entry.portal)).size).toBeGreaterThan(20);
    const seen = new Set<string>();
    for (const entry of PORTAL_PAGES) {
      expect(entry.path.startsWith('/')).toBe(true);
      expect(entry.label.length).toBeGreaterThan(0);
      const address = `${entry.portal}:${entry.path}`;
      expect(seen.has(address)).toBe(false);
      seen.add(address);
    }
  });
});

const group = (provider: string, ids: string[], total = ids.length): SearchGroup => ({
  provider,
  portal: 'crm',
  portal_name: 'CRM',
  entity_key: 'lead',
  entity_label: 'Lead',
  total,
  hits: ids.map((id) => ({ id, provider, portal: 'crm', title: `T${id}`, subtitle: null, path: `/l/${id}`, url: `https://crm.duncit.com/l/${id}` })),
});

describe('sections', () => {
  it('turns a group into record options with a provider-scoped id', () => {
    expect(recordOptions(group('crm.lead', ['1']))).toEqual([
      { kind: 'record', id: 'crm.lead:1', title: 'T1', subtitle: null, path: '/l/1', portal: 'crm', url: 'https://crm.duncit.com/l/1' },
    ]);
  });

  it('builds a section per group that has hits, headed by the translated entity and carrying the console and total', () => {
    const sections = groupSections([group('crm.lead', ['1', '2'], 9), group('crm.call', [])], (g) => `H:${g.entity_key}`);
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ id: 'crm.lead', heading: 'H:lead', portalName: 'CRM', total: 9 });
    expect(sections[0]?.options).toHaveLength(2);
  });

  it('builds page sections only for the lists that have pages', () => {
    const here: PageOption[] = [{ kind: 'page', id: 'a', label: 'A', path: '/a', portal: null }];
    expect(pageSections(here, [], { here: 'Here', others: 'Others' }).map((s) => s.id)).toEqual(['pages-here']);
    expect(pageSections([], here, { here: 'Here', others: 'Others' }).map((s) => s.id)).toEqual(['pages-others']);
    expect(pageSections([], [], { here: 'Here', others: 'Others' })).toEqual([]);
  });

  it('flattens sections into reading order', () => {
    const records = groupSections([group('crm.lead', ['1', '2'])], () => 'H');
    const pages = pageSections([{ kind: 'page', id: 'a', label: 'A', path: '/a', portal: null }], [], { here: 'Here', others: 'Others' });
    expect(flatten([...pages, ...records]).map((option) => option.id)).toEqual(['a', 'crm.lead:1', 'crm.lead:2']);
  });
});
