import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildManifest, extractNavLiteral, flattenNav, pagesOf, render } from '../generate-portal-pages.mjs';

test('extractNavLiteral takes the whole nav array and ignores brackets inside strings and comments', () => {
  const source = `export const appConfig = { key: 'x', nav: [ { label: 'A ] [', to: '/a' }, /* ] */ { label: "B", to: '/b', children: [ { label: \`C]\`, to: '/c' } ] }, // ]\n ], modules: [] };`;
  const literal = extractNavLiteral(source);
  assert.ok(literal.startsWith('[') && literal.endsWith(']'));
  assert.ok(literal.includes("'/c'") && !literal.includes('modules'));
});

test('extractNavLiteral is null without a nav array or when the array never closes', () => {
  assert.equal(extractNavLiteral('const a = 1'), null);
  assert.equal(extractNavLiteral('nav: [ { label: "A"'), null);
  assert.equal(extractNavLiteral('nav: [ /* never closed'), null);
});

test('flattenNav lists every level with the menu path above it, skips parents without a page and outside paths', () => {
  const pages = flattenNav([
    { label: 'Home', labelKey: 'k.home', to: '/' },
    { label: 'Leads', children: [{ label: 'Venue', to: '/venue', keywords: ['cafe'], children: [{ label: 'Deep', to: '/venue/deep' }] }] },
    { label: 'Docs', to: 'https://example.com' },
    { label: 'Empty keywords', to: '/e', keywords: [] },
    null,
  ]);
  assert.deepEqual(pages, [
    { path: '/', label: 'Home', labelKey: 'k.home' },
    { path: '/venue', label: 'Venue', section: 'Leads', keywords: ['cafe'] },
    { path: '/venue/deep', label: 'Deep', section: 'Leads › Venue' },
    { path: '/e', label: 'Empty keywords' },
  ]);
});

test('pagesOf reads the console key and its pages, once per path', () => {
  const config = `export const appConfig = { key: 'crm', nav: [{ label: 'A', to: '/a' }, { label: 'A again', to: '/a' }, { label: 'B', to: '/b' }] }`;
  assert.deepEqual(pagesOf(config), { key: 'crm', pages: [{ path: '/a', label: 'A' }, { path: '/b', label: 'B' }] });
});

test('pagesOf gives a console named dynamic no pages, and refuses a menu it cannot read', () => {
  assert.deepEqual(pagesOf("const c = { key: 'marketing', nav: [...MARKETING_NAV] }"), { key: 'marketing', pages: [] });
  assert.throws(() => pagesOf("const c = { nav: [] }"), /no literal `key`/);
  assert.throws(() => pagesOf("const c = { key: 'new' }"), /no `nav: \[\.\.\.\]` literal/);
  assert.throws(() => pagesOf("const c = { key: 'new', nav: [...BUILT_BY_CODE] }"), /not a plain literal/);
});

test('pagesOf evaluates tech with the names its nav borrows', () => {
  const config = "const c = { key: 'tech', nav: [{ label: 'Status', to: `${MOBILE_APPS_PATH}/status` }, ...MOBILE_APP_LIST.map((e) => ({ label: e.label, to: e.slug })), SIMULATOR_NAV] }";
  assert.deepEqual(pagesOf(config).pages, [{ path: '/mobile-apps/status', label: 'Status' }]);
});

test('render writes one line per page into the typed list', () => {
  const file = render([{ portal: 'crm', path: '/a', label: 'A' }]);
  assert.match(file, /export const PORTAL_PAGES: readonly ManifestPage\[\] = \[\n  \{"portal":"crm","path":"\/a","label":"A"\},\n\];/);
});

test("every console's menu is readable as data, so none drops out of the search unseen", () => {
  const { manifest, problems } = buildManifest();
  assert.deepEqual(problems, []);
  assert.ok(manifest.length > 300);
  assert.ok(manifest.some((page) => page.portal === 'crm' && page.section === 'Leads › Settings'));
});
