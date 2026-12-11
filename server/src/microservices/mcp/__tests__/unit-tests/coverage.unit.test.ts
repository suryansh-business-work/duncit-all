import { coverageReport, exposureClassOf, isDocumented } from '../../catalog/coverage';
import { EXPOSURE_CLASSES, MODULE_NOT_EXPOSED, REASON_CLASS } from '../../catalog/coverage-classes';
import type { GraphQLTool, McpCatalog, McpTool } from '../../tools/tool.types';
import { buildFixtureCatalog, toolNamed } from './fixtures';

const catalog = buildFixtureCatalog();
const graphqlTool = (name: string): GraphQLTool => {
  const tool = toolNamed(catalog, name);
  if (tool.source !== 'graphql') throw new Error(`${name} is not a GraphQL tool`);
  return tool;
};
/** A copy of the fixture catalog — a new object, so the report is measured afresh. */
const variant = (over: Partial<McpCatalog>): McpCatalog => ({ ...catalog, ...over });

describe('exposureClassOf', () => {
  it('files a module kept out whole as security-restricted unless the module is named otherwise', () => {
    expect(exposureClassOf({ module: 'authTypeDefs', reason: MODULE_NOT_EXPOSED })).toBe('SECURITY_RESTRICTED');
    expect(exposureClassOf({ module: 'envEntryTypeDefs', reason: MODULE_NOT_EXPOSED })).toBe('SECURITY_RESTRICTED');
    expect(exposureClassOf({ module: 'rootTypeDefs', reason: MODULE_NOT_EXPOSED })).toBe('SYSTEM_ONLY');
    expect(exposureClassOf({ module: 'chatVoiceTypeDefs', reason: MODULE_NOT_EXPOSED })).toBe('HUMAN_ONLY');
  });

  it('files a denied field by its reason, whatever module it is in', () => {
    expect(exposureClassOf({ module: 'chatTypeDefs', reason: 'returns TURN relay credentials' })).toBe('SECURITY_RESTRICTED');
    expect(exposureClassOf({ module: 'mcpTypeDefs', reason: 'only the person may approve a connection' })).toBe('HUMAN_ONLY');
    expect(exposureClassOf({ module: 'unitTestRunTypeDefs', reason: 'called by CI, not a person' })).toBe('SYSTEM_ONLY');
    expect(exposureClassOf({ module: 'mcpTypeDefs', reason: 'served by mcp_audit_tools, which reports the same coverage' })).toBe('SERVED_BY_OTHER_TOOL');
    expect(exposureClassOf({ module: 'paymentTypeDefs', reason: 'served by uploads_download_file as a private link that saves the file for 10 minutes' })).toBe('SERVED_BY_OTHER_TOOL');
    expect(exposureClassOf({ module: 'giftCardOrderTypeDefs', reason: 'returns a shipping label PDF as base64 — a console download' })).toBe('OPTIONAL');
  });

  it('answers null for a reason nobody has filed, so the gate can name it', () => {
    expect(exposureClassOf({ module: 'podTypeDefs', reason: 'a brand-new reason' })).toBeNull();
  });

  it('files every reason under exactly one of the five classes', () => {
    expect(new Set(REASON_CLASS.values())).toEqual(new Set(EXPOSURE_CLASSES));
    expect(REASON_CLASS.size).toBeGreaterThan(90);
  });
});

describe('isDocumented', () => {
  it('counts the SDL description of a query', () => {
    expect(isDocumented(catalog.schema, graphqlTool('pods_pods_table'))).toBe(true);
  });

  it('counts a field doc’s summary where the SDL says nothing', () => {
    expect(isDocumented(catalog.schema, graphqlTool('pods_create_pod'))).toBe(true);
  });

  it('does not count a tool whose only text is its field’s name, query or mutation', () => {
    expect(isDocumented(catalog.schema, graphqlTool('pods_pod_count'))).toBe(false);
    expect(isDocumented(catalog.schema, graphqlTool('pods_send_pod_reminder'))).toBe(false);
  });

  it('does not count a tool whose field the schema no longer has', () => {
    expect(isDocumented(catalog.schema, { ...graphqlTool('pods_pod_count'), field: 'gone' })).toBe(false);
  });
});

describe('coverageReport on the fixture catalog', () => {
  const report = coverageReport(catalog);
  const graphql = catalog.tools.filter((tool) => tool.source === 'graphql');

  it('counts every operation: the tools are the eligible ones, and every one is listed on a connector', () => {
    expect(report.tools).toBe(graphql.length);
    expect(report.operations).toBe(graphql.length + catalog.skipped.length);
    expect(report.curated_tools).toBe(catalog.tools.length - graphql.length);
    expect(report.eligible).toBe(graphql.length);
    expect(report.covered).toBe(graphql.length);
    expect(report.coverage_pct).toBe(100);
    expect(report.unlisted).toEqual([]);
    expect(report.needing_confirmation).toBe(catalog.tools.filter((tool) => tool.confirm).length);
  });

  it('names each tool that only repeats its field’s name, with its category', () => {
    const names = report.undocumented.map((gap) => gap.name);
    expect(names).toEqual(expect.arrayContaining(['pods_pod_count', 'pods_send_pod_reminder']));
    expect(names).not.toContain('pods_pods_table');
    expect(names).not.toContain('pods_create_pod');
    expect(report.undocumented.find((gap) => gap.name === 'pods_pod_count')).toEqual({
      name: 'pods_pod_count',
      field: 'podCount',
      kind: 'QUERY',
      module: 'podTypeDefs',
      category: 'pods',
      category_label: 'Pods',
      risk: 'READ',
    });
    expect(report.documented).toBe(graphql.length - report.undocumented.length);
    expect(report.documented_pct).toBe(Math.floor((report.documented / graphql.length) * 1000) / 10);
  });

  it('files every left-out operation with its class, and leaves none unclassified', () => {
    expect(report.unclassified).toEqual([]);
    expect(report.exemptions).toEqual(
      expect.arrayContaining([
        { field: 'login', kind: 'MUTATION', module: 'authTypeDefs', reason: MODULE_NOT_EXPOSED, exposure: 'SECURITY_RESTRICTED' },
        { field: 'staffCallIceServers', kind: 'QUERY', module: 'chatTypeDefs', reason: 'returns TURN relay credentials', exposure: 'SECURITY_RESTRICTED' },
        { field: '_empty', kind: 'QUERY', module: 'rootTypeDefs', reason: MODULE_NOT_EXPOSED, exposure: 'SYSTEM_ONLY' },
      ])
    );
    const total = report.by_class.reduce((sum, row) => sum + row.operations, 0);
    expect(total).toBe(catalog.skipped.length);
    expect(report.by_class.map((row) => row.exposure)).toEqual([...EXPOSURE_CLASSES]);
  });

  it('gives one row per module, sorted, with its tools, documented tools and exemptions', () => {
    expect(report.modules.map((row) => row.module)).toEqual([...report.modules.map((row) => row.module)].sort((a, b) => a.localeCompare(b)));
    const pods = report.modules.find((row) => row.module === 'podTypeDefs');
    expect(pods).toEqual({ module: 'podTypeDefs', category: 'pods', category_label: 'Pods', operations: 7, tools: 7, documented: 7 - 4, exempt: 0 });
    const auth = report.modules.find((row) => row.module === 'authTypeDefs');
    expect(auth).toEqual({ module: 'authTypeDefs', category: null, category_label: null, operations: 2, tools: 0, documented: 0, exempt: 2 });
    const chat = report.modules.find((row) => row.module === 'chatTypeDefs');
    expect(chat).toMatchObject({ operations: 2, tools: 1, exempt: 1 });
    expect(report.modules.reduce((sum, row) => sum + row.operations, 0)).toBe(report.operations);
  });

  it('measures a catalog once', () => {
    expect(coverageReport(catalog)).toBe(report);
  });
});

describe('coverageReport when something is missing', () => {
  it('names a reason nobody has classified', () => {
    const report = coverageReport(variant({ skipped: [...catalog.skipped, { field: 'newThing', kind: 'MUTATION', module: 'podTypeDefs', reason: 'a brand-new reason' }] }));
    expect(report.unclassified).toEqual([{ field: 'newThing', kind: 'MUTATION', module: 'podTypeDefs', reason: 'a brand-new reason', exposure: null }]);
  });

  it('counts a tool no connector lists as not covered, and floors the share so it never rounds up to 100', () => {
    const orphan: McpTool = { ...graphqlTool('pods_pod_count'), name: 'nowhere_tool', category: 'nowhere' as GraphQLTool['category'] };
    const tools = [...catalog.tools, orphan];
    const report = coverageReport(variant({ tools, byName: new Map(tools.map((tool) => [tool.name, tool])) }));
    expect(report.unlisted).toEqual(['nowhere_tool']);
    expect(report.covered).toBe(report.eligible - 1);
    expect(report.coverage_pct).toBeLessThan(100);
    expect(report.coverage_pct).toBe(Math.floor((report.covered / report.eligible) * 1000) / 10);
  });

  it('reads 100% of nothing when a catalog has no API tools at all', () => {
    const curated = catalog.tools.filter((tool) => tool.source !== 'graphql');
    const report = coverageReport(variant({ tools: curated, skipped: [] }));
    expect(report).toMatchObject({ operations: 0, tools: 0, eligible: 0, covered: 0, coverage_pct: 100, documented_pct: 100, modules: [] });
  });
});
