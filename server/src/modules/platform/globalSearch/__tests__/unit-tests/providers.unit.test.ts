/**
 * Every provider turns a row of its own table into a headline, a line under it
 * and a page of its console. The rows here are built from each provider's real
 * `select`, so a field the provider reads but never selects (it would always be
 * blank on the live page) is caught as well as a path that is not safe to open.
 */
import { SEARCH_PROVIDERS } from '../../globalSearch.registry';
import { toHit } from '../../globalSearch.run';
import type { SearchProvider, SearchRow } from '../../globalSearch.types';

interface FieldNode {
  name: string;
  children: FieldNode[] | null;
}

/** `id name post { id title } owner: user { name }` as a tree of response keys (aliases win). */
function parseSelection(select: string): FieldNode[] {
  const tokens = select.match(/[{}:]|[^\s{}:]+/g) ?? [];
  let position = 0;
  const readSet = (): FieldNode[] => {
    const nodes: FieldNode[] = [];
    while (position < tokens.length && tokens[position] !== '}') {
      const name = tokens[position++] as string;
      if (tokens[position] === ':') position += 2;
      let children: FieldNode[] | null = null;
      if (tokens[position] === '{') {
        position += 1;
        children = readSet();
        position += 1;
      }
      nodes.push({ name, children });
    }
    return nodes;
  };
  return readSet();
}

type Fill = (field: string, depth: number) => unknown;

const build = (nodes: FieldNode[], fill: Fill, depth = 0): SearchRow =>
  Object.fromEntries(nodes.map((node) => [node.name, node.children ? build(node.children, fill, depth + 1) : fill(node.name, depth)]));

const SAMPLE_VALUES: Array<[string, Fill]> = [
  ['text', (field) => (field === 'id' ? 'abc123' : `Sample ${field}`)],
  ['null', () => null],
  ['number', () => 7],
  ['zero', () => 0],
  ['true', () => true],
  ['false', () => false],
  ['empty', () => ''],
  ['list', () => ['PENDING_REVIEW', 'second']],
  ['emptyList', () => []],
  ['enum', (field) => (field === 'id' ? 'abc123' : 'IN_PROGRESS')],
  ['date', (field) => (field === 'id' ? 'abc123' : '2026-12-22T10:00:00.000Z')],
  ['long', (field) => (field === 'id' ? 'abc123' : 'x'.repeat(400))],
];

const flatten = (nodes: FieldNode[], prefix = ''): string[] =>
  nodes.flatMap((node) => (node.children ? flatten(node.children, `${prefix}${node.name}.`) : [`${prefix}${node.name}`]));

/** Every row the provider could be shown: uniform values, each field alone blank, each field alone filled. */
function rowsFor(provider: SearchProvider): SearchRow[] {
  const nodes = parseSelection(provider.select);
  const paths = flatten(nodes);
  const rows = SAMPLE_VALUES.map(([, fill]) => build(nodes, fill));
  const byPath = (target: string, inside: Fill, outside: Fill): SearchRow => {
    const walk = (list: FieldNode[], prefix: string): SearchRow =>
      Object.fromEntries(
        list.map((node) => [
          node.name,
          node.children ? walk(node.children, `${prefix}${node.name}.`) : (`${prefix}${node.name}` === target ? inside : outside)(node.name, 0),
        ])
      );
    return walk(nodes, '');
  };
  const sample = SAMPLE_VALUES[0]?.[1] as Fill;
  const blank: Fill = () => null;
  for (const path of paths) {
    rows.push(byPath(path, blank, sample));
    rows.push(byPath(path, sample, blank));
    rows.push(byPath(path, () => 'ECOMM', sample));
    rows.push(byPath(path, () => 'ECOMM', blank));
    rows.push(byPath(path, () => 7, blank));
    rows.push(byPath(path, () => true, blank));
    rows.push(byPath(path, () => 'APPROVED', sample));
  }
  for (const node of nodes.filter((n) => n.children)) {
    rows.push({ ...build(nodes, sample), [node.name]: 'Sample' });
    rows.push({ ...build(nodes, sample), [node.name]: [] });
    rows.push({ ...build(nodes, sample), [node.name]: [build(node.children as FieldNode[], sample), null] });
  }
  const contactRows = nodes.some((n) => n.name === 'contacts') ? REALISTIC.CONTACTS ?? [] : [];
  return [...rows, ...contactRows, ...(REALISTIC[provider.key] ?? [])];
}

/** Rows the generic shapes cannot guess: a provider that only shows one channel, type or ownership. */
const REALISTIC: Record<string, SearchRow[]> = {
  'products.podShopOrder': [
    { id: 'o1', order_no: 'A-1', buyer_name: 'Asha', total: 499, currency_symbol: '₹', fulfilment_status: 'SHIPPED', channel: 'POD_SHOP' },
    { id: 'o2', order_no: 'A-2', channel: 'ECOMM' },
  ],
  'products.inventoryProduct': [
    { id: 'p1', product_name: 'Mug', sku: 'M1', brand_id: 'b1', brand_name: 'Acme', ownership: 'BRAND', status: 'ACTIVE', selling_price: 100 },
    { id: 'p2', product_name: 'Mug', ownership: 'BRAND', brand_id: null },
    { id: 'p3', product_name: 'Mug', ownership: 'DUNCIT' },
  ],
  'website-app.websiteContent': ['NEWSROOM', 'BLOG', 'SOLUTIONS', 'CAREERS', 'OTHER'].map((type) => ({ id: 'w1', title: 'Page', type, category: 'News', is_published: true })),
  'uploads.uploadedFile': [{ id: 'f1', file_name: 'a.png', folder: 'x', kind: 'IMAGE', store: 'VPS', status: 'DELETED' }],
  'marketing.campaign': [
    { id: 'c1', name: 'Diwali', channel: 'EMAIL', status: 'SENT' },
    { id: 'c2', name: 'Diwali', channel: 'SOMETHING_NEW', status: 'SENT' },
  ],
  CONTACTS: [
    { id: 'l1', city: 'Lucknow', contacts: [null, { name: 'A' }, { mobile_number: '9876543210' }] },
    { id: 'l2', city: 'Lucknow', contacts: [{ email: 'a@b.com' }] },
    { id: 'l3', city: 'Lucknow', contacts: 'not a list' },
  ],
};

const BAD_TEXT = /undefined|\[object Object\]|\bNaN\b|\bnull\b/;

describe.each(SEARCH_PROVIDERS.map((provider) => [provider.key, provider] as const))('provider %s', (_key, provider) => {
  const rows = rowsFor(provider);
  
  it('selects an id and at least one field it reads', () => {
    const fields = flatten(parseSelection(provider.select));
    expect(fields).toContain('id');
    expect(fields.length).toBeGreaterThan(1);
  });

  it('opens a safe page of its console with a headline for a realistic row', () => {
    const hits = rows.map((row) => toHit(provider, row)).filter((hit) => hit !== null);
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      expect(hit.path).toMatch(/^\/[^/\\\s]/);
      expect(hit.title).not.toMatch(BAD_TEXT);
      if (hit.subtitle) expect(hit.subtitle).not.toMatch(BAD_TEXT);
    }
  });

  it('never throws and never prints placeholders for any shape its row can take', () => {
    for (const row of rows) {
      const title = provider.title(row);
      const subtitle = provider.subtitle?.(row) ?? null;
      const path = provider.path(row);
      expect(title === null || typeof title === 'string').toBe(true);
      expect(subtitle === null || typeof subtitle === 'string').toBe(true);
      expect(path === null || typeof path === 'string').toBe(true);
      if (title) expect(title).not.toMatch(BAD_TEXT);
      if (subtitle) expect(subtitle).not.toMatch(BAD_TEXT);
      if (typeof path === 'string' && path) expect(path).not.toMatch(/undefined|\[object Object\]|\/null\b/);
    }
  });
});
