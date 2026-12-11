import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MCP_COVERAGE, type CoverageReport } from '../../../src/pages/api-coverage/queries';
import { resetTableProbe, searchRows } from '../../mocks/table-stub';
import { renderWithProviders } from '../../testkit';

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

import CoveragePage from '../../../src/pages/api-coverage/CoveragePage';

const exemption = (field: string, exposure: string | null, reason: string) => ({
  __typename: 'McpCoverageExemption',
  field,
  kind: 'MUTATION',
  module: 'authTypeDefs',
  reason,
  exposure,
});

const REPORT: CoverageReport = {
  operations: 1250,
  tools: 1000,
  curated_tools: 80,
  eligible: 1000,
  covered: 1000,
  coverage_pct: 100,
  documented: 725,
  documented_pct: 72.5,
  needing_confirmation: 300,
  unlisted: [],
  by_class: [{ __typename: 'McpCoverageClassCount', exposure: 'SECURITY_RESTRICTED', operations: 250 }],
  modules: [
    { __typename: 'McpCoverageModule', module: 'podTypeDefs', category: 'pods', category_label: 'Pods', operations: 10, tools: 10, documented: 8, exempt: 0 },
    { __typename: 'McpCoverageModule', module: 'authTypeDefs', category: null, category_label: null, operations: 31, tools: 0, documented: 0, exempt: 31 },
  ],
  exemptions: [exemption('login', 'SECURITY_RESTRICTED', 'its module is not exposed to MCP')],
  undocumented: [
    { __typename: 'McpCoverageGap', name: 'pods_pod_count', field: 'podCount', kind: 'QUERY', module: 'podTypeDefs', category: 'pods', category_label: 'Pods', risk: 'READ' },
  ],
  unclassified: [],
};

const mock = (report: CoverageReport): MockedResponse => ({
  request: { query: MCP_COVERAGE },
  result: { data: { mcpCoverage: { __typename: 'McpCoverage', ...report } } },
});

beforeEach(() => resetTableProbe());

describe('CoveragePage', () => {
  it('shows the headline figures with what each one counts', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock(REPORT)] });
    expect(await screen.findByTestId('row-podTypeDefs')).toBeInTheDocument();
    expect(screen.getByTestId('mcp-coverage-coverage')).toHaveTextContent('100%');
    expect(screen.getByTestId('mcp-coverage-coverage')).toHaveTextContent('1,000 of 1,000 eligible operations are on a connector');
    expect(screen.getByTestId('mcp-coverage-documented')).toHaveTextContent('72.5%');
    expect(screen.getByTestId('mcp-coverage-documented')).toHaveTextContent('725 of 1,000 tools say what they do');
    expect(screen.getByTestId('mcp-coverage-operations')).toHaveTextContent('1,250');
    expect(screen.getByTestId('mcp-coverage-curated')).toHaveTextContent('80');
    expect(screen.getByTestId('mcp-coverage-exempt')).toHaveTextContent('1');
    expect(screen.getByTestId('mcp-coverage-confirm')).toHaveTextContent('300');
    expect(screen.queryByTestId('mcp-coverage-attention')).not.toBeInTheDocument();
  });

  it('lists every module first, a module kept out whole by name, and finds one by its category', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock(REPORT)] });
    expect(await screen.findByTestId('row-authTypeDefs')).toHaveTextContent('Kept out');
    expect(screen.getByTestId('row-podTypeDefs')).toHaveTextContent('Pods');
    const found = await searchRows('pods');
    expect(found?.rows).toEqual([expect.objectContaining({ module: 'podTypeDefs' })]);
  });

  it('opens the undescribed tools on their tab, searchable by name', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock(REPORT)] });
    await screen.findByTestId('row-podTypeDefs');
    fireEvent.click(screen.getByRole('tab', { name: 'Undescribed tools' }));
    expect(await screen.findByTestId('row-pods_pod_count')).toHaveTextContent('podCount');
    expect((await searchRows('pod_count'))?.rows).toHaveLength(1);
    expect((await searchRows('nothing-like-it'))?.rows).toHaveLength(0);
  });

  it('opens what stays out on its tab, with each operation’s class and reason', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock(REPORT)] });
    await screen.findByTestId('row-podTypeDefs');
    fireEvent.click(screen.getByRole('tab', { name: 'Kept out' }));
    const row = await screen.findByTestId('row-MUTATION:login');
    expect(row).toHaveTextContent('Security restricted');
    expect(row).toHaveTextContent('its module is not exposed to MCP');
    expect((await searchRows('not exposed'))?.rows).toHaveLength(1);
  });

  it('says when every tool is described', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock({ ...REPORT, undocumented: [] })] });
    await screen.findByTestId('row-podTypeDefs');
    fireEvent.click(screen.getByRole('tab', { name: 'Undescribed tools' }));
    expect(await screen.findByText('Every tool says what it does.')).toBeInTheDocument();
  });

  it('warns when an operation is kept out unclassified or a tool is on no connector, as CI does', async () => {
    const broken = { ...REPORT, unlisted: ['ghost_tool'], unclassified: [exemption('newThing', null, 'a brand-new reason')] };
    renderWithProviders(<CoveragePage />, { mocks: [mock(broken)] });
    expect(await screen.findByTestId('mcp-coverage-attention')).toHaveTextContent(
      '1 operation(s) are kept out for a reason nobody has classified, and 1 tool(s) are on no connector. CI fails until they are fixed.'
    );
  });

  it('shows the loading state until the report arrives', () => {
    renderWithProviders(<CoveragePage />, { mocks: [mock(REPORT)] });
    expect(screen.getByTestId('mcp-coverage-coverage')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('says so when the report cannot be loaded', async () => {
    renderWithProviders(<CoveragePage />, { mocks: [{ request: { query: MCP_COVERAGE }, error: new Error('network down') }] });
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });
});
