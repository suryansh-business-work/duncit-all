#!/usr/bin/env node
/**
 * Writes the list of pages of EVERY console, from each console's own `nav`
 * (portals/<name>/src/config/app-config.ts), into
 * packages/shell/src/chrome/global-search/portal-pages.generated.ts.
 *
 * Why generated: the header search finds pages of the consoles the person is NOT
 * in too ("Lead Quality Score" typed in Finance opens CRM). Each console's menu
 * lives in its own package, so the shell cannot import them; the list travels as
 * data, the same arrangement as generate-shipped-keys.mjs. Which consoles' pages
 * are offered is decided at run time by the roles the server says open each one.
 *
 * `nav` must be a plain literal (labels, keys, paths, children). A console whose
 * menu is built by code must be named in DYNAMIC_NAV below with the reason, so a
 * new one cannot silently drop out of the search.
 *
 * Run `node scripts/generate-portal-pages.mjs` after changing a console's menu;
 * `--check` fails instead of writing, which is what CI runs.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORTALS = join(ROOT, 'portals');
const OUT = join(ROOT, 'packages/shell/src/chrome/global-search/portal-pages.generated.ts');
const NAME = 'generate-portal-pages';
const SEPARATOR = ' › ';

/** Consoles whose menu is built by code. Their pages are not in the cross-console search. */
export const DYNAMIC_NAV = {
  partners: 'its menu is one studio at a time, built from the person\'s studios (studio-nav.ts)',
  marketing: 'its menu is assembled from helper calls over route constants spread across many files (config/nav.ts)',
};

/**
 * Names a console's nav literal uses that are defined elsewhere. Only what the
 * literal needs to evaluate: the entries built from them at run time (one per
 * mobile app, the simulator group) are not in the cross-console search.
 */
export const NAV_CONTEXT = {
  tech: { MOBILE_APPS_PATH: '/mobile-apps', MOBILE_APP_LIST: [], AUDIENCE_CAPTION: {}, SIMULATOR_NAV: null },
};

/** The text of the `[...]` that follows `nav:` — strings and comments are skipped so brackets inside them do not count. */
export function extractNavLiteral(source) {
  const start = source.search(/\bnav\s*:\s*\[/);
  if (start === -1) return null;
  const open = source.indexOf('[', start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (char === '"' || char === "'" || char === '`') {
      for (i += 1; i < source.length && source[i] !== char; i += 1) if (source[i] === '\\') i += 1;
    } else if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
    } else if (char === '/' && source[i + 1] === '*') {
      i = source.indexOf('*/', i + 2);
      if (i === -1) return null;
      i += 1;
    } else if (char === '[') {
      depth += 1;
    } else if (char === ']') {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}

/** Every entry with a page of its own, with the menu path above it. */
export function flattenNav(items, section) {
  return items.filter((item) => item && typeof item === 'object').flatMap((item) => {
    const here = section ? `${section}${SEPARATOR}${item.label}` : item.label;
    const children = Array.isArray(item.children) ? flattenNav(item.children, here) : [];
    if (typeof item.to !== 'string' || !item.to.startsWith('/')) return children;
    const page = { path: item.to, label: item.label };
    if (item.labelKey) page.labelKey = item.labelKey;
    if (section) page.section = section;
    if (Array.isArray(item.keywords) && item.keywords.length) page.keywords = item.keywords;
    return [page, ...children];
  });
}

/** One console's pages, or throws a message saying why its menu cannot be read as data. */
export function pagesOf(configSource) {
  const key = /\bkey\s*:\s*['"]([^'"]+)['"]/.exec(configSource)?.[1];
  if (!key) throw new Error('has no literal `key`');
  if (key in DYNAMIC_NAV) return { key, pages: [] };
  const literal = extractNavLiteral(configSource);
  if (!literal) throw new Error('has no `nav: [...]` literal');
  let nav;
  try {
    // Through JSON so the result is plain data of this realm, not the evaluator's.
    nav = JSON.parse(JSON.stringify(vm.runInNewContext(`(${literal})`, { ...NAV_CONTEXT[key] }, { timeout: 1000 })));
  } catch (error) {
    throw new Error(`its nav is not a plain literal (${error.message}); list it in DYNAMIC_NAV if it is built by code`);
  }
  const seen = new Set();
  const pages = flattenNav(nav).filter((page) => !seen.has(page.path) && seen.add(page.path));
  return { key, pages };
}

export function buildManifest() {
  const manifest = [];
  const problems = [];
  for (const dir of readdirSync(PORTALS, { withFileTypes: true })) {
    const config = join(PORTALS, dir.name, 'src/config/app-config.ts');
    if (!dir.isDirectory() || !existsSync(config)) continue;
    try {
      const { key, pages } = pagesOf(readFileSync(config, 'utf8'));
      for (const page of pages) manifest.push({ portal: key, ...page });
    } catch (error) {
      problems.push(`portals/${dir.name}: ${error.message}`);
    }
  }
  manifest.sort((a, b) => a.portal.localeCompare(b.portal));
  return { manifest, problems };
}

export function render(manifest) {
  const body = manifest.map((page) => `  ${JSON.stringify(page)},`).join('\n');
  return `import type { ManifestPage } from './types';

/**
 * GENERATED by \`node scripts/generate-portal-pages.mjs\` from every console's \`nav\` — do not
 * edit by hand. Pages of the consoles the person is NOT in, so the header
 * search can offer them (which of them are shown is decided by the roles the
 * server says open each console).
 */
export const PORTAL_PAGES: readonly ManifestPage[] = [
${body}
];
`;
}

function main() {
  const { manifest, problems } = buildManifest();
  if (problems.length) {
    console.error(`${NAME}:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  const file = render(manifest);
  if (process.argv.includes('--check')) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8').replaceAll('\r\n', '\n') : '';
    if (current !== file) {
      console.error(`${NAME}: portal-pages.generated.ts is out of date with the consoles' menus.\nRun \`node scripts/generate-portal-pages.mjs\` and commit the result.`);
      process.exit(1);
    }
    return;
  }
  writeFileSync(OUT, file);
  console.log(`${NAME}: ${manifest.length} pages from ${new Set(manifest.map((p) => p.portal)).size} consoles`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
