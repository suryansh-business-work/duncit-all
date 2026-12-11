import type { GraphQLSchema } from 'graphql';
import type { GraphQLTool, McpCatalog, McpTool, SkippedField } from '../tools/tool.types';
import { categoryLabel, MODULE_CATEGORY, type ModuleName } from './categories';
import { EXPOSURE_CLASSES, MODULE_CLASS, MODULE_NOT_EXPOSED, REASON_CLASS, type ExposureClass } from './coverage-classes';
import { MCP_ENDPOINTS } from './endpoints';
import { fieldDocOf } from './field-docs';
import { isListedOn } from './visibility';

/**
 * MCP coverage: of every Query and Mutation the API serves, how many an AI
 * client can reach, how many of those say what they do, and why each of the
 * rest stays out. Read by the MCP console's Coverage page (mcpCoverage), by
 * mcp_audit_tools, and by coverage-gate.unit.test.ts, which fails CI when an
 * operation is left out without a classified reason or a new tool ships
 * without a description.
 *
 * An operation is ELIGIBLE when it is a tool; it is COVERED when at least one
 * connector lists that tool. Every other operation is exempt, filed under a
 * class in coverage-classes.ts — so "100% coverage" means every operation an
 * agent may run is reachable, never that credentials or payments are exposed.
 */

export interface CoverageExemption {
  field: string;
  kind: string;
  module: string;
  reason: string;
  /** null only when the reason is not filed yet — the CI gate fails on it. */
  exposure: ExposureClass | null;
}

export interface CoverageGap {
  name: string;
  field: string;
  kind: string;
  module: string;
  category: string;
  category_label: string;
  risk: string;
}

export interface CoverageModule {
  module: string;
  category: string | null;
  category_label: string | null;
  operations: number;
  tools: number;
  documented: number;
  exempt: number;
}

export interface CoverageReport {
  operations: number;
  tools: number;
  curated_tools: number;
  eligible: number;
  covered: number;
  coverage_pct: number;
  documented: number;
  documented_pct: number;
  needing_confirmation: number;
  unlisted: string[];
  by_class: { exposure: ExposureClass; operations: number }[];
  modules: CoverageModule[];
  exemptions: CoverageExemption[];
  undocumented: CoverageGap[];
  unclassified: CoverageExemption[];
}

export function exposureClassOf(skipped: Pick<SkippedField, 'module' | 'reason'>): ExposureClass | null {
  if (skipped.reason === MODULE_NOT_EXPOSED) return MODULE_CLASS[skipped.module] ?? 'SECURITY_RESTRICTED';
  return REASON_CLASS.get(skipped.reason) ?? null;
}

/** Whether a tool says more than its field's name: a field doc's summary, or the field's own SDL description. */
export function isDocumented(schema: GraphQLSchema, tool: GraphQLTool): boolean {
  const root = tool.kind === 'QUERY' ? schema.getQueryType() : schema.getMutationType();
  return Boolean(fieldDocOf(tool.kind, tool.field)?.summary?.trim() || root?.getFields()[tool.field]?.description?.trim());
}

/** Floored to one decimal, so 100 is shown only when nothing at all is missing. */
const percent = (part: number, whole: number): number => (whole === 0 ? 100 : Math.floor((part / whole) * 1000) / 10);

const isGraphQL = (tool: McpTool): tool is GraphQLTool => tool.source === 'graphql';

function moduleRows(tools: readonly GraphQLTool[], documented: ReadonlySet<GraphQLTool>, skipped: readonly SkippedField[]): CoverageModule[] {
  const rows = new Map<string, CoverageModule>();
  const rowOf = (module: string): CoverageModule => {
    const existing = rows.get(module);
    if (existing) return existing;
    const category = MODULE_CATEGORY[module as ModuleName] ?? null;
    const row = { module, category, category_label: category && categoryLabel(category), operations: 0, tools: 0, documented: 0, exempt: 0 };
    rows.set(module, row);
    return row;
  };
  for (const tool of tools) {
    const row = rowOf(tool.module);
    row.operations += 1;
    row.tools += 1;
    if (documented.has(tool)) row.documented += 1;
  }
  for (const field of skipped) {
    const row = rowOf(field.module);
    row.operations += 1;
    row.exempt += 1;
  }
  return [...rows.values()].sort((a, b) => a.module.localeCompare(b.module));
}

function buildReport(catalog: McpCatalog): CoverageReport {
  const graphql = catalog.tools.filter(isGraphQL);
  const documented = new Set(graphql.filter((tool) => isDocumented(catalog.schema, tool)));
  const listed = new Set(graphql.filter((tool) => MCP_ENDPOINTS.some((endpoint) => isListedOn(tool, endpoint.key))));
  const exemptions = catalog.skipped.map((field) => ({ ...field, exposure: exposureClassOf(field) }));
  return {
    operations: graphql.length + catalog.skipped.length,
    tools: graphql.length,
    curated_tools: catalog.tools.length - graphql.length,
    eligible: graphql.length,
    covered: listed.size,
    coverage_pct: percent(listed.size, graphql.length),
    documented: documented.size,
    documented_pct: percent(documented.size, graphql.length),
    needing_confirmation: catalog.tools.filter((tool) => tool.confirm).length,
    unlisted: graphql.filter((tool) => !listed.has(tool)).map((tool) => tool.name),
    by_class: EXPOSURE_CLASSES.map((exposure) => ({ exposure, operations: exemptions.filter((row) => row.exposure === exposure).length })),
    modules: moduleRows(graphql, documented, catalog.skipped),
    exemptions,
    undocumented: graphql
      .filter((tool) => !documented.has(tool))
      .map(({ name, field, kind, module, category, risk }) => ({ name, field, kind, module, category, category_label: categoryLabel(category), risk })),
    unclassified: exemptions.filter((row) => row.exposure === null),
  };
}

/** The catalog never changes while the process runs (Lite's rebuild makes a new one), so each is measured once. */
const reports = new WeakMap<McpCatalog, CoverageReport>();

export function coverageReport(catalog: McpCatalog): CoverageReport {
  const cached = reports.get(catalog);
  if (cached) return cached;
  const report = buildReport(catalog);
  reports.set(catalog, report);
  return report;
}
