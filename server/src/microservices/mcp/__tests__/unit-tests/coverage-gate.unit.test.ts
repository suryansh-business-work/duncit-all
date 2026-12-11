/**
 * The MCP coverage gate (CLAUDE.md rule 84): the REAL catalog, built from the
 * API's typeDefs exactly as the server builds it, must leave no operation
 * unmapped. Shared Gates runs this file on every push and pull request (the
 * "MCP coverage gate" job), so a new feature fails by name when:
 *
 *  - one of its operations is kept out of MCP for a reason nobody has filed
 *    under a class in catalog/coverage-classes.ts (an explicit exemption);
 *  - one of its tools is listed on no connector, so no agent can reach it;
 *  - one of its tools says nothing beyond its field's name. Give the field an
 *    SDL description, or a summary in catalog/docs/<feature>.docs.ts.
 *
 * The tools that were already undescribed when the gate arrived are listed in
 * mcp-undocumented-baseline.json. The list may only shrink: describe a tool and
 * take it off (run this file with UPDATE_MCP_COVERAGE_BASELINE=1 to rewrite it).
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { coverageReport } from '../../catalog/coverage';

registerCatalogSource({ typeDefsByModule, resolvers });
const report = coverageReport(getCatalog());

const BASELINE_FILE = path.join(__dirname, '..', 'mcp-undocumented-baseline.json');
const undocumented = report.undocumented.map((gap) => gap.name).sort((a, b) => a.localeCompare(b));

if (process.env.UPDATE_MCP_COVERAGE_BASELINE === '1') fs.writeFileSync(BASELINE_FILE, `${JSON.stringify(undocumented, null, 2)}\n`);
const baseline: readonly string[] = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));
const known = new Set(baseline);
const current = new Set(undocumented);

describe('MCP coverage gate', () => {
  it('files every operation that is not a tool under a class (an explicit exemption)', () => {
    const unfiled = report.unclassified.map((row) => `${row.kind}:${row.field} (${row.module}) — "${row.reason}"`);
    expect(unfiled).toEqual([]);
  });

  it('lists every eligible operation on at least one connector: 100% coverage', () => {
    expect(report.unlisted).toEqual([]);
    expect(report.covered).toBe(report.eligible);
    expect(report.coverage_pct).toBe(100);
  });

  it('ships no new tool that says nothing beyond its field’s name', () => {
    const fresh = undocumented.filter((name) => !known.has(name));
    expect(fresh).toEqual([]);
  });

  it('takes a tool off the baseline once it is described or gone, so the list only shrinks', () => {
    const stale = baseline.filter((name) => !current.has(name));
    expect(stale).toEqual([]);
  });

  it('keeps the baseline sorted and free of repeats, so a change to it reads as one line', () => {
    expect(baseline).toEqual([...new Set(baseline)].sort((a, b) => a.localeCompare(b)));
  });

  it('counts every API operation exactly once: as a tool or as an exemption', () => {
    expect(report.operations).toBe(report.tools + report.exemptions.length);
    expect(report.modules.reduce((sum, row) => sum + row.operations, 0)).toBe(report.operations);
    expect(report.by_class.reduce((sum, row) => sum + row.operations, 0)).toBe(report.exemptions.length);
  });
});
