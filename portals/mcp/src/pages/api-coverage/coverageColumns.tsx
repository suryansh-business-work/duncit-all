import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { EXPOSURE_CLASS, TOOL_KIND, TOOL_RISK, vocabularyColors, vocabularyLabel, vocabularyOptions } from '../../lib/labels';
import type { ExemptionRow, GapRow, ModuleRow } from './queries';

const RISK_COLORS = vocabularyColors(TOOL_RISK);
const EXPOSURE_COLORS = vocabularyColors(EXPOSURE_CLASS);
const UNCLASSIFIED = 'UNCLASSIFIED';

/** Modules: how many of each module's operations are tools, are described, or stay out. */
export function buildModuleColumns(t: Translate): DuncitColumn<ModuleRow>[] {
  return [
    { field: 'module', headerName: t('mcp.coverage.columnModule'), type: 'text', flex: 1, minWidth: 220 },
    {
      field: 'category_label',
      headerName: t('mcp.coverage.columnCategory'),
      type: 'text',
      width: 180,
      valueGetter: (row) => row.category_label ?? t('mcp.coverage.notExposedModule'),
    },
    { field: 'operations', headerName: t('mcp.coverage.columnOperations'), type: 'number', width: 130 },
    { field: 'tools', headerName: t('mcp.coverage.columnTools'), type: 'number', width: 110 },
    { field: 'documented', headerName: t('mcp.coverage.columnDocumented'), type: 'number', width: 130 },
    {
      field: 'undocumented',
      headerName: t('mcp.coverage.columnUndocumented'),
      type: 'number',
      width: 140,
      valueGetter: (row) => row.tools - row.documented,
    },
    { field: 'exempt', headerName: t('mcp.coverage.columnExempt'), type: 'number', width: 120 },
  ];
}

/** Undescribed tools: what an agent is told nothing about beyond a name. */
export function buildGapColumns(t: Translate): DuncitColumn<GapRow>[] {
  return [
    { field: 'name', headerName: t('mcp.coverage.columnTool'), type: 'text', flex: 1, minWidth: 240 },
    { field: 'field', headerName: t('mcp.coverage.columnOperation'), type: 'text', width: 220 },
    { field: 'category_label', headerName: t('mcp.coverage.columnCategory'), type: 'text', width: 160 },
    {
      field: 'risk',
      headerName: t('mcp.tools.columnRisk'),
      type: 'enum',
      options: vocabularyOptions(TOOL_RISK, t),
      width: 130,
      valueGetter: (row) => vocabularyLabel(TOOL_RISK, row.risk, t),
      cellRenderer: (row) => <StatusChip status={row.risk} colorMap={RISK_COLORS} label={vocabularyLabel(TOOL_RISK, row.risk, t)} variant="outlined" />,
    },
    { field: 'module', headerName: t('mcp.coverage.columnModule'), type: 'text', width: 200 },
  ];
}

/** Kept out: every operation that is not a tool, its class and the reason. */
export function buildExemptionColumns(t: Translate): DuncitColumn<ExemptionRow>[] {
  const exposureLabel = (row: ExemptionRow) => (row.exposure ? vocabularyLabel(EXPOSURE_CLASS, row.exposure, t) : t('mcp.exposure.unclassified'));
  return [
    { field: 'field', headerName: t('mcp.coverage.columnOperation'), type: 'text', flex: 1, minWidth: 220 },
    { field: 'kind', headerName: t('mcp.coverage.columnKind'), type: 'text', width: 120, valueGetter: (row) => vocabularyLabel(TOOL_KIND, row.kind, t) },
    {
      field: 'exposure',
      headerName: t('mcp.coverage.columnClass'),
      type: 'enum',
      options: vocabularyOptions(EXPOSURE_CLASS, t),
      width: 200,
      valueGetter: exposureLabel,
      cellRenderer: (row) => <StatusChip status={row.exposure ?? UNCLASSIFIED} colorMap={EXPOSURE_COLORS} label={exposureLabel(row)} variant="outlined" />,
    },
    { field: 'reason', headerName: t('mcp.coverage.columnReason'), type: 'text', flex: 1, minWidth: 280 },
    { field: 'module', headerName: t('mcp.coverage.columnModule'), type: 'text', width: 200 },
  ];
}
