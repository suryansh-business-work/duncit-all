import { MCP_CATEGORIES } from '../../catalog/categories';
import { coverageReport } from '../../catalog/coverage';
import { endpointsForCategory, MCP_ENDPOINTS } from '../../catalog/endpoints';
import { ToolInputError } from '../../execute/validate';
import { auditToolsTool } from '../../tools/meta/audit.tool';
import type { McpCatalog } from '../../tools/tool.types';
import { buildFixtureCatalog, PODS_STAFF, PUBLIC_URL, READ_ONLY, settings, toolContext } from './fixtures';

interface CatalogAudit {
  total_tools: number;
  by_kind: Record<string, number>;
  by_risk: Record<string, number>;
  needing_confirmation: number;
  reaching_outside_duncit: number;
  categories: Array<{ category: string; label: string; tools: number; by_risk: Record<string, number>; served_on: string[] }>;
  connectors: Array<{ key: string; label: string; url: string; categories: readonly string[]; tools: number; curated_tools: number; listed_tools: number }>;
  not_exposed: { total: number; by_reason: Array<{ reason: string; count: number; examples: string[] }> };
  coverage: Record<string, unknown>;
}
interface Report {
  catalog: CatalogAudit;
  switches: Record<string, unknown>;
  mine?: { usable_tools: number; hidden_tools: Record<string, number>; connectors: Array<{ key: string; url: string; tools: number }> };
}

const catalog = buildFixtureCatalog();

/**
 * The OpenWA tools are generated from the gateway's capability registry (one per capability Duncit runs, plus
 * the registry's four), so their number moves with the registry; the rest of the counts below are fixed.
 */
const openwa = catalog.tools.filter((tool) => tool.category === 'openwa');
const OPENWA = {
  total: openwa.length,
  read: openwa.filter((tool) => tool.risk === 'READ').length,
  write: openwa.filter((tool) => tool.risk === 'WRITE').length,
  destructive: openwa.filter((tool) => tool.risk === 'DESTRUCTIVE').length,
  confirm: openwa.filter((tool) => tool.confirm).length,
  outward: openwa.filter((tool) => tool.outward).length,
};
const audit = async (args: Record<string, unknown> = {}, options: Parameters<typeof toolContext>[0] = {}) =>
  (await auditToolsTool.run(toolContext({ user: PODS_STAFF, catalog, ...options }), args)) as Report;

describe('mcp_audit_tools — the catalog', () => {
  it('counts every tool by kind and risk', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    // 9 platform tools + 13 CRM lead research tools (PRD 31) + list_crm_leads_to_move and move_crm_leads
    // + 3 read-only Lead Quality V2 tools (social intelligence, diagnostics, preview)
    // + 3 read-only social media tools (post pictures, batch, video frames)
    // + 4 pod money tools (read-only)
    // + tech_mobile_release_readiness + uploads_upload_file (a write that can fetch a link) are curated.
    // pods_page_state and simulator_screenshot, both reads, are two of them.
    // + tech_runtime_health and tech_runtime_error_details (Tech › Runtime Health, read-only).
    // + tech_status_summary, tech_status_history and tech_status_incidents (the public status page, read-only).
    // + uploads_download_file (a console download as a private link, read-only).
    // + the OpenWA tools (the registry's).
    // + 24 AiSensy delivery tools: 19 reads, 4 writes (sync, reconcile, replay, retry) and delete_template.
    // + 18 External Lead Discovery tools: 10 reads, 7 writes and strategic_cancel_research.
    // + 8 nearby mapping tools: 3 reads and 5 writes.
    // + 2 zone readiness tools (read-only): the list of zones and the members of one.
    expect(OPENWA.total).toBeGreaterThan(100);
    expect(report.total_tools).toBe(109 + OPENWA.total);
    expect(report.by_kind).toEqual({ CURATED: 96 + OPENWA.total, QUERY: 7, MUTATION: 6 });
    expect(report.by_risk).toEqual({ READ: 75 + OPENWA.read, WRITE: 29 + OPENWA.write, DESTRUCTIVE: 5 + OPENWA.destructive });
  });

  it('counts the tools that need a yes and the ones that reach outside Duncit', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    // + add_qualified_leads, cancel_lead_search_job and move_crm_leads.
    // + every OpenWA tool that changes WhatsApp.
    // + aisensy_delete_template, aisensy_replay_failed_webhook and aisensy_retry_failed_message.
    // + strategic_sync_crm, strategic_schedule_research and strategic_cancel_research.
    expect(OPENWA.confirm).toBe(OPENWA.write + OPENWA.destructive);
    expect(report.needing_confirmation).toBe(12 + OPENWA.confirm);
    // + discover_external_leads and retry_lead_search_job (Serper, Instagram),
    // + get_social_profile_intelligence and preview_lead_quality_recalculation (Instagram Business Discovery),
    // + the three social media tools (Meta's Graph API and CDN),
    // + uploads_upload_file (a public link or an app's file).
    // + the OpenWA tools that reach people on WhatsApp.
    // + aisensy_delete_template and aisensy_retry_failed_message (AiSensy itself, and a real person).
    // + the five strategic tools that search Google and Instagram or place an address.
    // + the four nearby mapping tools that ask Google Maps.
    expect(report.reaching_outside_duncit).toBe(22 + OPENWA.outward);
  });

  it('reports every category, with its risk split and where it is served', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    expect(report.categories.map((entry) => entry.category)).toEqual(MCP_CATEGORIES.map((category) => category.key));
    expect(report.categories.find((entry) => entry.category === 'pods')).toEqual({
      category: 'pods',
      label: 'Pods',
      tools: 13,
      by_risk: { READ: 9, WRITE: 3, DESTRUCTIVE: 1 },
      served_on: endpointsForCategory('pods'),
    });
    expect(report.categories.find((entry) => entry.category === 'hr')).toMatchObject({ tools: 0, by_risk: {} });
  });

  it('counts the API tools each connector serves, with its URL', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    const byKey = Object.fromEntries(report.connectors.map((connector) => [connector.key, connector]));
    expect(report.connectors).toHaveLength(MCP_ENDPOINTS.length);
    // Hand-written tools (pods_page_state among them) are not counted here: these are the API’s own.
    expect(byKey.pods).toMatchObject({ tools: 8, url: `${PUBLIC_URL}/pods/mcp`, label: 'Pods console' });
    expect(byKey.admin.tools).toBe(9);
    expect(byKey.finance.tools).toBe(3);
    expect(byKey.mcp.tools).toBe(0);
  });

  it('counts the hand-written tools each connector lists beside the API’s, so none reads empty', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    const byKey = Object.fromEntries(report.connectors.map((connector) => [connector.key, connector]));
    for (const connector of report.connectors) {
      expect([connector.key, connector.listed_tools]).toEqual([connector.key, connector.tools + connector.curated_tools]);
    }
    // The MCP console has no API tools of its own here, only the seven meta tools every connector lists.
    expect(byKey.mcp).toMatchObject({ tools: 0, curated_tools: 7, listed_tools: 7 });
    // OpenWA's tools are all hand-written from the gateway registry: the API count alone said almost nothing.
    expect(byKey.openwa.curated_tools).toBe(OPENWA.total + 7);
    // The gateway lists mcp_call_tool, which no console connector does.
    expect(byKey.pods.curated_tools).toBeGreaterThan(byKey.mcp.curated_tools);
  });

  it('lists the deliberately unexposed fields grouped by reason, most common first', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    expect(report.not_exposed).toEqual({
      total: 6,
      by_reason: [
        { reason: 'its module is not exposed to MCP', count: 4, examples: ['_empty', '_empty', 'login', 'verifyOtp'] },
        { reason: 'returns TURN relay credentials', count: 1, examples: ['staffCallIceServers'] },
        { reason: 'passwords are set by the person', count: 1, examples: ['resetUserPassword'] },
      ],
    });
  });

  it('shows at most five examples per reason, but the full count', async () => {
    const many: McpCatalog = {
      ...catalog,
      skipped: Array.from({ length: 7 }, (_, i) => ({ field: `field${i}`, kind: 'QUERY' as const, module: 'authTypeDefs', reason: 'its module is not exposed to MCP' })),
    };
    const { catalog: report } = await audit({ scope: 'catalog' }, { catalog: many });
    expect(report.not_exposed.by_reason).toEqual([
      { reason: 'its module is not exposed to MCP', count: 7, examples: ['field0', 'field1', 'field2', 'field3', 'field4'] },
    ]);
  });

  it('summarises the coverage of the whole API: the figures, and only the names that need a person', async () => {
    const { catalog: report } = await audit({ scope: 'catalog' });
    const full = coverageReport(catalog);
    expect(report.coverage).toEqual({
      operations: full.operations,
      eligible: full.eligible,
      covered: full.covered,
      coverage_pct: 100,
      documented_pct: full.documented_pct,
      by_class: full.by_class,
      unlisted: [],
      unclassified: [],
      undocumented: { total: full.undocumented.length, writes: full.undocumented.filter((gap) => gap.risk !== 'READ').length },
    });
    // pod, podCount, joinFreePod and sendPodReminder say nothing beyond their names; two of them write.
    expect(report.coverage.undocumented).toEqual({ total: expect.any(Number), writes: expect.any(Number) });
    expect(full.undocumented.filter((gap) => gap.risk !== 'READ').map((gap) => gap.field)).toEqual(expect.arrayContaining(['joinFreePod', 'sendPodReminder']));
  });

  it('names an operation kept out for a reason nobody has classified, so the person sees what CI will fail on', async () => {
    const unfiled: McpCatalog = {
      ...catalog,
      skipped: [...catalog.skipped, { field: 'brandNewExport', kind: 'QUERY' as const, module: 'podTypeDefs', reason: 'a reason nobody has filed yet' }],
    };
    const { catalog: report } = await audit({ scope: 'catalog' }, { catalog: unfiled });
    expect(report.coverage.unclassified).toEqual(['brandNewExport']);
    expect(report.coverage.operations).toBe(coverageReport(catalog).operations + 1);
  });

  it('shows the switches an MCP manager has thrown', async () => {
    const report = await audit(
      { scope: 'catalog' },
      { settings: settings({ write_tools_enabled: false, default_injection_guard: 'warn', disabled_tools: ['pods_pod'], disabled_categories: ['chat'] }) }
    );
    expect(report.switches).toEqual({ write_tools_enabled: false, default_injection_guard: 'warn', disabled_tools: ['pods_pod'], disabled_categories: ['chat'] });
  });

  it('leaves out the personal section for scope "catalog"', async () => {
    expect(await audit({ scope: 'catalog' })).not.toHaveProperty('mine');
  });
});

describe('mcp_audit_tools — scope "mine"', () => {
  it('is the default scope', async () => {
    expect(await audit()).toHaveProperty('mine');
  });

  it('says how many tools the person can use and why each of the rest is hidden', async () => {
    const { mine } = await audit();
    expect(mine?.usable_tools).toBe(25);
    // Pods staff cannot open the CRM or Marketing consoles, so the 13 CRM lead tools,
    // the 2 Move leads tools, the 3 Lead Quality V2 tools and the 3 social media tools are hidden too.
    // The OpenWA tools, the 2 Runtime Health tools and the 3 status page tools need the Tech console,
    // the 24 AiSensy delivery tools need the Communications console and the 28 Strategic Onboarding tools the Onboarding console.
    expect(mine?.hidden_tools).toEqual({ DISABLED: 0, READ_ONLY_CONNECTION: 0, WRITES_DISABLED: 0, NO_PORTAL_ACCESS: 84 + OPENWA.total });
  });

  it('accounts for every tool on a read-only connection', async () => {
    const { mine } = await audit({}, { scopes: READ_ONLY });
    // A write is refused for the connection before its console is asked about (move_crm_leads included).
    const openwaWrites = OPENWA.write + OPENWA.destructive;
    expect(mine?.hidden_tools).toEqual({ DISABLED: 0, READ_ONLY_CONNECTION: 34 + openwaWrites, WRITES_DISABLED: 0, NO_PORTAL_ACCESS: 54 + OPENWA.read });
    expect((mine?.usable_tools ?? 0) + Object.values(mine?.hidden_tools ?? {}).reduce((a, b) => a + b, 0)).toBe(catalog.tools.length);
  });

  it('counts switched-off tools and categories, and writes switched off', async () => {
    const { mine } = await audit({}, { settings: settings({ disabled_tools: ['pods_pod'], disabled_categories: ['chat'], write_tools_enabled: false }) });
    expect(mine?.hidden_tools).toMatchObject({ DISABLED: 2, WRITES_DISABLED: 34 + OPENWA.write + OPENWA.destructive });
  });

  it('lists the person’s own connectors with what each would list', async () => {
    const { mine } = await audit();
    expect(mine?.connectors).toEqual([
      { key: 'app', url: `${PUBLIC_URL}/app/mcp`, tools: 20 },
      { key: 'partners', url: `${PUBLIC_URL}/partners/mcp`, tools: 20 },
      { key: 'pods', url: `${PUBLIC_URL}/pods/mcp`, tools: 20 },
      { key: 'mcp', url: `${PUBLIC_URL}/mcp/mcp`, tools: 7 },
      // Duncit Lite is open to every MCP user (its own resolvers decide what each may do).
      { key: 'lite', url: `${PUBLIC_URL}/lite/mcp`, tools: 7 },
    ]);
  });

  it.each([[{ scope: 'everyone' }], [{ scope: 'mine', extra: 1 }]])('refuses invalid arguments %j', async (args) => {
    await expect(audit(args)).rejects.toBeInstanceOf(ToolInputError);
  });
});
