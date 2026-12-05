import { RUNNABLE, type Capability } from '@modules/platform/openwa/capabilities/registry';
import { cachedInputSchema } from '@modules/platform/openwa/openwa.input';
import { categoryLabel } from '../../catalog/categories';
import { defineTool } from '../define';
import type { CuratedTool } from '../tool.types';
import { OPENWA_LISTING, runOpenwa } from './openwa.shared';

/**
 * One MCP tool per OpenWA capability Duncit runs, made from the registry
 * (server/src/modules/platform/openwa/capabilities): its name, its input schema (the gateway's own, with
 * account_id instead of the session), its risk and whether the user must agree first. Each runs that
 * one capability through openwaRead / openwaWrite, so the server checks the seat, the account, the
 * chat, consent and pace, and keeps it in the OpenWA audit log. A new gateway operation becomes a tool
 * only once someone assesses it in the registry.
 */

/** The catalog's tag for every tool: its category and its risk (catalog/build.ts). */
const RISK_LABEL = { READ: 'Read-only', WRITE: 'Writes data', DESTRUCTIVE: 'Destructive' } as const;
const NEEDS_YES = ' Needs the user’s OK (mcp_confirm).';

const ENGINE_NOTE = {
  both: '',
  wwjs: ' Only an account on the whatsapp-web.js engine can do this. Without account_id one that can is picked; a Baileys account answers ENGINE_UNSUPPORTED naming one that can.',
  baileys: ' Only an account on the Baileys engine can do this. Without account_id one that can is picked; a whatsapp-web.js account answers ENGINE_UNSUPPORTED naming one that can (openwa_accounts shows each engine).',
} as const;

const titleOf = (capability: Capability): string => {
  const words = (capability.tool ?? capability.op).replace(/^openwa_/, '').split('_').join(' ');
  return `OpenWA: ${words}`;
};

export function descriptionOf(capability: Capability): string {
  const area = capability.area.charAt(0).toUpperCase() + capability.area.slice(1);
  const sentence = capability.note.replace(/\.?$/, '.');
  const outward = capability.outward ? ' Reaches real people on WhatsApp: show the user exactly what goes out, and to whom, first.' : '';
  const yes = capability.access === 'READ' ? '' : NEEDS_YES;
  return `[${categoryLabel('openwa')} · ${RISK_LABEL[capability.access]}] ${area}: ${sentence}${ENGINE_NOTE[capability.engines]}${outward}${yes} Name the account with account_id (openwa_accounts); chats take a number or a JID. Answers with evidence: verification, source, scope, page and reasons — never treat UNVERIFIED as empty.`;
}

export function capabilityTool(capability: Capability): CuratedTool {
  const mode = capability.access === 'READ' ? 'READ' : 'WRITE';
  return defineTool({
    name: capability.tool ?? capability.op,
    title: titleOf(capability),
    description: descriptionOf(capability),
    category: 'openwa',
    risk: capability.access,
    confirm: capability.access !== 'READ',
    outward: capability.outward,
    listedOn: OPENWA_LISTING,
    schema: cachedInputSchema(capability),
    run: (context, args) => runOpenwa(context, mode, capability.op, args),
  });
}

export const OPENWA_CAPABILITY_TOOLS: readonly CuratedTool[] = RUNNABLE.map(capabilityTool);
