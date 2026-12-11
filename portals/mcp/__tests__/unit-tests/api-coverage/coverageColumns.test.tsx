import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { fallbackT } from '@duncit/shell';
import type { DuncitColumn } from '@duncit/table';
import { buildExemptionColumns, buildGapColumns, buildModuleColumns } from '../../../src/pages/api-coverage/coverageColumns';
import type { ExemptionRow, GapRow, ModuleRow } from '../../../src/pages/api-coverage/queries';

function columnOf<T>(columns: DuncitColumn<T>[], field: string): DuncitColumn<T> {
  const found = columns.find((entry) => entry.field === field);
  if (!found) throw new Error(`no column ${field}`);
  return found;
}

const podsModule: ModuleRow = { module: 'podTypeDefs', category: 'pods', category_label: 'Pods', operations: 12, tools: 10, documented: 7, exempt: 2 };
const authModule: ModuleRow = { module: 'authTypeDefs', category: null, category_label: null, operations: 31, tools: 0, documented: 0, exempt: 31 };
const gap: GapRow = { name: 'pods_pod_count', field: 'podCount', kind: 'QUERY', module: 'podTypeDefs', category: 'pods', category_label: 'Pods', risk: 'WRITE' };
const exemption: ExemptionRow = { field: 'login', kind: 'MUTATION', module: 'authTypeDefs', reason: 'its module is not exposed to MCP', exposure: 'SECURITY_RESTRICTED' };

describe('buildModuleColumns', () => {
  const columns = buildModuleColumns(fallbackT);

  it('lists each module with its operations, tools, described and undescribed tools, and what stays out', () => {
    expect(columns.map((entry) => entry.field)).toEqual(['module', 'category_label', 'operations', 'tools', 'documented', 'undocumented', 'exempt']);
  });

  it('counts the undescribed tools from the tools and the described ones', () => {
    expect(columnOf(columns, 'undocumented').valueGetter?.(podsModule)).toBe(3);
    expect(columnOf(columns, 'undocumented').valueGetter?.(authModule)).toBe(0);
  });

  it('names a module kept out whole instead of leaving its category blank', () => {
    expect(columnOf(columns, 'category_label').valueGetter?.(podsModule)).toBe('Pods');
    expect(columnOf(columns, 'category_label').valueGetter?.(authModule)).toBe('Kept out');
  });
});

describe('buildGapColumns', () => {
  const columns = buildGapColumns(fallbackT);

  it('lists the tool, its operation, category, risk and module', () => {
    expect(columns.map((entry) => entry.field)).toEqual(['name', 'field', 'category_label', 'risk', 'module']);
  });

  it('reads the risk in words and draws it as a chip', () => {
    expect(columnOf(columns, 'risk').valueGetter?.(gap)).toBe('Write');
    render(<>{columnOf(columns, 'risk').cellRenderer?.(gap)}</>);
    expect(screen.getByText('Write')).toBeInTheDocument();
  });
});

describe('buildExemptionColumns', () => {
  const columns = buildExemptionColumns(fallbackT);

  it('lists the operation, its kind, class, reason and module', () => {
    expect(columns.map((entry) => entry.field)).toEqual(['field', 'kind', 'exposure', 'reason', 'module']);
  });

  it('reads the kind and the class in words', () => {
    expect(columnOf(columns, 'kind').valueGetter?.(exemption)).toBe('Mutation');
    expect(columnOf(columns, 'exposure').valueGetter?.(exemption)).toBe('Security restricted');
    expect(columnOf(columns, 'exposure').valueGetter?.({ ...exemption, exposure: 'OPTIONAL' })).toBe('Optional');
  });

  it('says plainly when nobody has classified a reason yet', () => {
    const unfiled = { ...exemption, exposure: null };
    expect(columnOf(columns, 'exposure').valueGetter?.(unfiled)).toBe('Not classified');
    render(<>{columnOf(columns, 'exposure').cellRenderer?.(unfiled)}</>);
    expect(screen.getByText('Not classified')).toBeInTheDocument();
  });

  it('draws a classified reason as a chip in its class', () => {
    render(<>{columnOf(columns, 'exposure').cellRenderer?.({ ...exemption, exposure: 'HUMAN_ONLY' })}</>);
    expect(screen.getByText('Only a person')).toBeInTheDocument();
  });
});
