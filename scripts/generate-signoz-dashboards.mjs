#!/usr/bin/env node
/**
 * Writes one SigNoz dashboard per app and per portal into signoz/dashboards/
 * (apps/<app>.json, portals/<portal>.json) from the APPS and PORTALS lists in
 * packages/logs/src/config.ts. See scripts/lib/signoz-dashboards.mjs.
 *
 *   node scripts/generate-signoz-dashboards.mjs          write the files
 *   node scripts/generate-signoz-dashboards.mjs --check  fail if any file is stale (CI)
 *   node scripts/generate-signoz-dashboards.mjs --push   also upsert them in SigNoz (by title)
 *
 * --push reads SIGNOZ_URL (default https://signoz.duncit.com) and SIGNOZ_API_KEY
 * (SigNoz → Settings → API Keys) from the shell; the key is never written anywhere.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDashboard, dashboardPath, listSurfaces, pushDashboards, serialize } from './lib/signoz-dashboards.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NAME = 'generate-signoz-dashboards';
const CHECK = process.argv.includes('--check');
const PUSH = process.argv.includes('--push');
const OUT_DIRS = ['signoz/dashboards/apps', 'signoz/dashboards/portals'];

const config = readFileSync(join(ROOT, 'packages/logs/src/config.ts'), 'utf8');
const files = new Map(
  listSurfaces(config).map((surface) => [dashboardPath(surface), buildDashboard(surface)]),
);

/** JSON files on disk that no surface generates any more (a removed portal). */
const orphans = OUT_DIRS.flatMap((dir) =>
  existsSync(join(ROOT, dir))
    ? readdirSync(join(ROOT, dir)).map((f) => `${dir}/${f}`).filter((p) => !files.has(p))
    : [],
);

if (CHECK) {
  const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8').replaceAll('\r\n', '\n') : null);
  const stale = [...files].filter(([p, d]) => read(p) !== serialize(d)).map(([p]) => p);
  const problems = [...stale, ...orphans];
  if (problems.length > 0) {
    console.error(`${NAME}: out of date — ${problems.join(', ')}`);
    console.error(`${NAME}: run \`node scripts/${NAME}.mjs\` and commit signoz/dashboards/.`);
    process.exit(1);
  }
  console.log(`${NAME}: ${files.size} dashboards up to date`);
  process.exit(0);
}

for (const [path, dashboard] of files) {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), serialize(dashboard));
}
for (const path of orphans) rmSync(join(ROOT, path));
console.log(`${NAME}: wrote ${files.size} dashboards${orphans.length ? `, removed ${orphans.length}` : ''}`);

if (PUSH) {
  const apiKey = process.env.SIGNOZ_API_KEY;
  if (!apiKey) {
    console.error(`${NAME}: --push needs SIGNOZ_API_KEY (SigNoz → Settings → API Keys)`);
    process.exit(1);
  }
  const baseUrl = process.env.SIGNOZ_URL || 'https://signoz.duncit.com';
  const { created, updated } = await pushDashboards([...files.values()], { baseUrl, apiKey });
  console.log(`${NAME}: SigNoz ${baseUrl} — ${created} created, ${updated} updated`);
}
