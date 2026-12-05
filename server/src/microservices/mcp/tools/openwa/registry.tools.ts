import { parse } from 'graphql';
import { z } from 'zod';
import { defineTool } from '../define';
import { runCrm as runOperation } from '../crm/lead-tools.shared';
import type { ToolContext } from '../tool.types';
import { OPENWA_LISTING } from './openwa.shared';

/**
 * The capability registry for an AI client: what the gateway can do and what Duncit does with each
 * operation (an openwa_* tool, an older crm_wa_* tool, or excluded and why), the totals, what still
 * needs work, and what is not available here. All from openwaCoverage, a page at a time. Read-only.
 */

const COVERAGE = parse(/* GraphQL */ `
  query McpOpenwaCoverage($filter: OpenWaCoverageFilter) {
    openwaCoverage(filter: $filter) {
      assessed_version
      engine
      total
      by_status {
        key
        count
      }
      by_access {
        key
        count
      }
      by_area {
        key
        count
      }
      by_reason {
        key
        count
      }
      tested
      verified
      gaps
      engines
      eligible
      mapped
      missing
      discoverable
      enabled
      disabled
      executable
      engine_unsupported
      live_tested
      failed
      pending_verification
      excluded
      coverage_pct
      executable_pct
      verified_pct
      last_ok_at
      last_failed_at
      by_area_coverage {
        area
        eligible
        mapped
        executable
        verified
        coverage_pct
      }
      by_engine {
        engine
        connected
        can_run
        only_here
        coverage_pct
      }
      returned
      rows {
        op
        method
        path
        area
        access
        status
        tool
        engines
        outward
        reason
        note
        enabled
        engine_supported
        executable
        verified
        last_ok_at
        last_failed_at
        last_failure
        gap
        test {
          verification
          checked_at
          http_status
          message
        }
      }
    }
  }
`);

interface Row {
  op: string;
  status: string;
  tool: string | null;
  reason: string | null;
  engine_supported: boolean | null;
  gap: string | null;
  engines: string;
  note: string;
  [field: string]: unknown;
}

interface Coverage {
  assessed_version: string;
  engine: string | null;
  engines: string[];
  total: number;
  returned: number;
  rows: Row[];
  [field: string]: unknown;
}

const PAGE_MAX = 100;

const paging = {
  page: z.number().int().min(1).max(1000).optional().describe('Page, from 1.'),
  page_size: z.number().int().min(1).max(PAGE_MAX).optional().describe(`Rows per page, up to ${PAGE_MAX} (default 50).`),
};

const filters = {
  status: z.enum(['IMPLEMENTED', 'EXISTING', 'EXCLUDED', 'UNASSESSED']).optional().describe('IMPLEMENTED (an openwa_* tool), EXISTING (an older crm_wa_* tool), EXCLUDED (with its reason) or UNASSESSED.'),
  access: z.enum(['READ', 'WRITE', 'DESTRUCTIVE']).optional(),
  area: z.string().trim().max(40).optional().describe('messages, groups, contacts, sessions, channels, status, labels, catalog, calls, media, webhooks…'),
  search: z.string().trim().max(100).optional().describe('Words in the operation, its path, its tool or its note.'),
};

function readCoverage(context: ToolContext, filter: Record<string, unknown>): Promise<Coverage> {
  return runOperation<Coverage>(context, COVERAGE, { filter }, 'openwaCoverage');
}

function pageOf<T>(rows: T[], page = 1, size = 50) {
  const start = (page - 1) * size;
  return { rows: rows.slice(start, start + size), page, page_size: size, has_more: start + size < rows.length };
}

export const openwaCapabilitiesTool = defineTool({
  name: 'openwa_capabilities',
  title: 'OpenWA capability registry',
  description:
    '[OpenWA (WhatsApp gateway) · Read-only] Every operation of the OpenWA WhatsApp gateway, and what Duncit does with it: the openwa_* tool that runs it (IMPLEMENTED), the older crm_wa_* tool that already does it (EXISTING), or why it is not offered (EXCLUDED: SECURITY, PERSON_ONLY, COMMUNICATIONS_PORTAL, DUNCIT_SAFETY, INTERNAL, MANAGED_BY_DUNCIT, IRREVERSIBLE). Each row has its access, the engines that can do it, whether it is switched on and its last live test. Filter by status, access, area or words; paged. Read a tool’s parameters with mcp_describe_tool.',
  category: 'openwa',
  listedOn: OPENWA_LISTING,
  schema: z.object({ ...filters, ...paging }).strict(),
  async run(context, args) {
    const { page, page_size, ...filter } = args;
    const coverage = await readCoverage(context, filter);
    return { assessed_version: coverage.assessed_version, engine: coverage.engine, matched: coverage.returned, ...pageOf(coverage.rows, page, page_size) };
  },
});

export const openwaCoverageTool = defineTool({
  name: 'openwa_coverage',
  title: 'OpenWA coverage report',
  description:
    '[OpenWA (WhatsApp gateway) · Read-only] The coverage report, stage by stage: how many gateway operations there are and how many are eligible (not excluded); how many a tool runs (mapped: openwa_* or an older crm_wa_*), is listed (discoverable), is switched on, can run now on a connected account’s engine (executable) and answered OK against the live gateway (verified, from live checks and real runs — never a mocked test); how many failed or still wait for verification; the exclusions by reason; percentages; coverage by area and by engine (whatsapp-web.js, Baileys); and the last OK and failed run. Follow with openwa_gaps for the list.',
  category: 'openwa',
  listedOn: OPENWA_LISTING,
  schema: z.object({}).strict(),
  async run(context) {
    const coverage = await readCoverage(context, {});
    return Object.fromEntries(Object.entries(coverage).filter(([key]) => key !== 'rows' && key !== 'returned'));
  },
});

export const openwaGapsTool = defineTool({
  name: 'openwa_gaps',
  title: 'OpenWA gaps',
  description:
    '[OpenWA (WhatsApp gateway) · Read-only] What still needs work: gateway operations not assessed yet, and implemented ones that are switched off, cannot run on the engine the gateway uses, were never tested live or failed their last live test — each with why. Paged.',
  category: 'openwa',
  listedOn: OPENWA_LISTING,
  schema: z.object(paging).strict(),
  async run(context, args) {
    const coverage = await readCoverage(context, { gaps_only: true });
    return { matched: coverage.returned, ...pageOf(coverage.rows.map(({ op, tool, status, gap }) => ({ op, tool, status, gap })), args.page, args.page_size) };
  },
});

/** How an operation only one engine runs becomes possible: an account on that engine. */
const engineFix = (engines: string): string =>
  `Link a number on the ${engines === 'baileys' ? 'Baileys' : 'whatsapp-web.js'} engine (CRM › WhatsApp › Accounts › Add account, or crm_wa_add_account with engine), then name that account with account_id. The same number can be linked on both engines.`;

export const openwaUnsupportedTool = defineTool({
  name: 'openwa_unsupported',
  title: 'OpenWA unsupported capabilities',
  description:
    '[OpenWA (WhatsApp gateway) · Read-only] What an AI client cannot do with the gateway, and why: operations Duncit excludes (credentials, a person’s own steps, the Communications Portal’s templates and campaigns, Duncit’s safety rules, internal plumbing) and those no connected account’s engine can do right now (with how to make them possible: link the number on the other engine in CRM › WhatsApp). Say this to the user instead of trying another way.',
  category: 'openwa',
  listedOn: OPENWA_LISTING,
  schema: z.object(paging).strict(),
  async run(context, args) {
    const coverage = await readCoverage(context, {});
    const rows = coverage.rows
      .filter((row) => row.status === 'EXCLUDED' || (row.status === 'IMPLEMENTED' && row.engine_supported === false))
      .map(({ op, status, reason, engines, note }) => ({ op, why: status === 'EXCLUDED' ? reason : `ENGINE (${engines} only)`, note, fix: status === 'EXCLUDED' ? null : engineFix(engines) }));
    return { engine: coverage.engine, engines: coverage.engines, matched: rows.length, ...pageOf(rows, args.page, args.page_size) };
  },
});

export const OPENWA_REGISTRY_TOOLS = [openwaCapabilitiesTool, openwaCoverageTool, openwaGapsTool, openwaUnsupportedTool] as const;
