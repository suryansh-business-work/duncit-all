import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { SearchItem } from '../src/types';
import type { GlobalSearchAiData, GlobalSearchData, SearchGroup } from '../src/chrome/global-search/types';

vi.mock('../src/chrome/global-search/portal-pages.generated', () => ({
  PORTAL_PAGES: [
    { portal: 'finance', path: '/invoices', label: 'Invoices', labelKey: 'shell.nav.invoices-not-in-bundle' },
    { portal: 'finance', path: '/payouts', label: 'Payouts' },
    { portal: 'crm', path: '/leads', label: 'Leads' },
  ],
}));

import { useSearchSections } from '../src/chrome/global-search/useSearchSections';

const items: SearchItem[] = [
  { label: 'Dashboard', to: '/' },
  { label: 'Venue Leads', to: '/venue-leads' },
];
const portals = new Map([
  ['finance', { name: 'Finance', url: 'https://finance.duncit.com/' }],
  ['crm', { name: 'CRM', url: 'https://crm.duncit.com/' }],
]);
const group: SearchGroup = {
  provider: 'crm.venueLead',
  portal: 'crm',
  portal_name: 'CRM',
  entity_key: 'venueLead',
  entity_label: 'A different server label',
  total: 1,
  hits: [{ id: 'v1', provider: 'crm.venueLead', portal: 'crm', title: 'Cafe', path: '/venue-leads/v1', url: 'https://crm.duncit.com/venue-leads/v1' }],
};
const records: GlobalSearchData = { text: 'x', groups: [group], searched: 1, skipped: 0, failed: 0 };
const ai: GlobalSearchAiData = { question: 'q', interpreted: [], groups: [{ ...group, entity_key: 'unknownEntity', entity_label: 'Fallback heading' }], searched: 1, skipped: 0, failed: 0 };

const base = { mode: 'search' as const, text: '', items, currentPortal: 'crm' as string | undefined, portals, records: null, ai: null };

describe('useSearchSections', () => {
  it('lists the opening menu of this console, and no other console, before anything is typed', () => {
    const { result } = renderHook(() => useSearchSections(base));
    expect(result.current.map((section) => section.id)).toEqual(['pages-here']);
    expect(result.current[0]?.options.map((option) => option.id)).toEqual(['here:/', 'here:/venue-leads']);
  });

  it('adds matching pages of the other consoles once two characters are typed, never of the console the person is in', () => {
    const { result } = renderHook(() => useSearchSections({ ...base, text: 'pay' }));
    expect(result.current.map((section) => section.id)).toEqual(['pages-others']);
    expect(result.current[0]?.options.map((option) => option.label)).toEqual(['Payouts']);
    const one = renderHook(() => useSearchSections({ ...base, text: 'p' }));
    expect(one.result.current).toEqual([]);
  });

  it('shows a page’s own label when its key has no translation and when it has no key', () => {
    const { result } = renderHook(() => useSearchSections({ ...base, text: 'in' }));
    expect(result.current.flatMap((section) => section.options.map((option) => (option.kind === 'page' ? option.label : '')))).toContain('Invoices');
  });

  it('treats every console as another one when the person’s console is unknown', () => {
    const { result } = renderHook(() => useSearchSections({ ...base, currentPortal: undefined, text: 'leads' }));
    expect(result.current.find((section) => section.id === 'pages-others')?.options.map((option) => option.label)).toEqual(['Leads']);
  });

  it('uses the console’s own ranker for its pages, without cutting to the page limit twice', () => {
    const rank = vi.fn(() => [{ label: 'Ranked', to: '/ranked' }]);
    const { result } = renderHook(() => useSearchSections({ ...base, text: 'zzz', rank }));
    expect(rank).toHaveBeenCalledWith(items, 'zzz');
    expect(result.current[0]?.options.map((option) => option.label)).toEqual(['Ranked']);
  });

  it('puts records after pages, headed by the translated entity or the server’s label when there is no translation', () => {
    const { result } = renderHook(() => useSearchSections({ ...base, records }));
    const record = result.current.find((section) => section.id === 'crm.venueLead');
    expect(record?.heading).toBe('Venue lead');
  });

  it('shows only the AI’s groups in the AI mode, headed by the server’s label when the key has no translation', () => {
    const { result } = renderHook(() => useSearchSections({ ...base, mode: 'ai', text: 'whatever', ai }));
    expect(result.current.map((section) => [section.id, section.heading])).toEqual([['crm.venueLead', 'Fallback heading']]);
    expect(renderHook(() => useSearchSections({ ...base, mode: 'ai' })).result.current).toEqual([]);
  });
});
