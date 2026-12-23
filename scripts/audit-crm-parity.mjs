#!/usr/bin/env node
/**
 * The CRM portal and the Duncit CRM app must offer the same features
 * (CLAUDE.md, Project Specific 10). They share one backend, so this compares
 * the GraphQL fields each of them calls, and fails when one side calls a field
 * the other does not — unless scripts/lib/crm-parity.json says why.
 *
 *   node scripts/audit-crm-parity.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calledFields, compare } from './lib/crm-parity.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** What the CRM portal shows: its own pages, and the shell pages every console hands it that a phone offers too. */
const WEB = [
  'portals/crm/src',
  'packages/shell/src/ai-limits',
  'packages/shell/src/background-jobs',
  'packages/shell/src/change-logs',
  'packages/shell/src/chrome/ProfilePage',
  'packages/shell/src/chrome/agent',
  'packages/shell/src/chrome/ask-bot',
  // The header search: every console's header opens it, and the CRM app has the same search on a phone.
  'packages/shell/src/chrome/global-search',
  // CRM › WhatsApp Groups renders this package's groups panel (its club panel is the Clubs console's, not CRM's).
  'packages/whatsapp-groups/src',
  // The Strategic Network tab on a venue, host or community lead.
  'packages/strategic-network/src',
  // CRM › Note Taker and a lead's Meetings tab render this package's console and linked panel.
  'packages/notetaker/src',
];
const APP = ['app/crm-app/src'];

const SKIP = new Set(['node_modules', 'generated', '__tests__', 'dist']);
/**
 * Folders inside a WEB entry that are not CRM's: the club WhatsApp panel belongs to the Clubs console and partners,
 * the AiSensy wallet panel to Communications and Marketing.
 */
const SKIP_PATHS = new Set(['packages/whatsapp-groups/src/club', 'packages/whatsapp-groups/src/aisensy-wallet']);

function sources(dir) {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(ROOT, rel)).isDirectory()) return SKIP.has(name) || SKIP_PATHS.has(rel) ? [] : sources(rel);
    if (!/\.tsx?$/.test(name) || /\.(test|cy)\.tsx?$/.test(name)) return [];
    return [{ path: rel, source: readFileSync(path.join(ROOT, rel), 'utf8') }];
  });
}

const exceptions = JSON.parse(readFileSync(path.join(ROOT, 'scripts/lib/crm-parity.json'), 'utf8'));
const web = calledFields(WEB.flatMap(sources));
const app = calledFields(APP.flatMap(sources));
const { missingInApp, missingInWeb, stale } = compare(web, app, exceptions);

for (const [field, file] of missingInApp) console.error(`✗ ${field} is on the CRM portal (${file}) and not in the CRM app`);
for (const [field, file] of missingInWeb) console.error(`✗ ${field} is in the CRM app (${file}) and not on the CRM portal`);
for (const field of stale) console.error(`✗ ${field} is listed in scripts/lib/crm-parity.json but is no longer an exception: remove it`);

const problems = missingInApp.length + missingInWeb.length + stale.length;
if (problems > 0) {
  console.error(
    `\naudit-crm-parity: ${problems} difference(s). Build the feature on the other side, or add the field to ` +
      'scripts/lib/crm-parity.json with the reason it belongs to one side only.',
  );
  process.exit(1);
}
console.log(`audit-crm-parity: the portal and the app call the same ${[...web.keys()].filter((f) => app.has(f)).length} fields ✓`);
