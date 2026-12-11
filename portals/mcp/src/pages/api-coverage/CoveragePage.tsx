import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { buildExemptionColumns, buildGapColumns, buildModuleColumns } from './coverageColumns';
import CoverageKpis from './CoverageKpis';
import CoverageTable from './CoverageTable';
import { MCP_COVERAGE, type ExemptionRow, type GapRow, type McpCoverageData, type ModuleRow } from './queries';

type CoverageTab = 'modules' | 'undocumented' | 'exempt';

const moduleId = (row: ModuleRow) => row.module;
const gapId = (row: GapRow) => row.name;
const exemptionId = (row: ExemptionRow) => `${row.kind}:${row.field}`;
const moduleSearch = (row: ModuleRow) => `${row.module} ${row.category_label ?? ''}`;
const gapSearch = (row: GapRow) => `${row.name} ${row.field} ${row.module} ${row.category_label}`;
const exemptionSearch = (row: ExemptionRow) => `${row.field} ${row.module} ${row.reason}`;

/**
 * Coverage: how much of the API an AI client reaches through MCP, how much of
 * it is described well enough to use, and why every other operation stays out.
 * The same report gates CI (coverage-gate.unit.test.ts on the server).
 */
export default function CoveragePage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<McpCoverageData>(MCP_COVERAGE);
  const report = data?.mcpCoverage;
  const tabs = useTabParam<CoverageTab>({
    items: [
      { value: 'modules', label: t('mcp.coverage.tabModules') },
      { value: 'undocumented', label: t('mcp.coverage.tabUndocumented') },
      { value: 'exempt', label: t('mcp.coverage.tabExempt') },
    ],
    fallback: 'modules',
  });
  const moduleColumns = useMemo(() => buildModuleColumns(t), [t]);
  const gapColumns = useMemo(() => buildGapColumns(t), [t]);
  const exemptionColumns = useMemo(() => buildExemptionColumns(t), [t]);
  const unclassified = report?.unclassified.length ?? 0;
  const unlisted = report?.unlisted.length ?? 0;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('mcp.coverage.title')} subtitle={t('mcp.coverage.subtitle')} />
      {error && !report ? <Alert severity="error">{t('mcp.common.loadFailed')}</Alert> : null}
      <CoverageKpis report={report} loading={loading && !report} />
      {unclassified + unlisted > 0 ? (
        <Alert severity="warning" data-testid="mcp-coverage-attention">
          {t('mcp.coverage.attention', { vars: { unclassified, unlisted } })}
        </Alert>
      ) : null}
      {loading && !report ? <Skeleton variant="rounded" height={320} /> : null}
      {report ? (
        <>
          <DuncitTabs {...tabs} />
          {tabs.value === 'modules' ? (
            <CoverageTable<ModuleRow>
              tableId="mcp-coverage-modules"
              ariaLabel={t('mcp.coverage.tabModules')}
              rows={report.modules}
              columns={moduleColumns}
              searchOf={moduleSearch}
              getRowId={moduleId}
              defaultSort={{ field: 'module', dir: 'asc' }}
              searchPlaceholder={t('mcp.coverage.searchModules')}
              emptyText={t('mcp.coverage.empty')}
            />
          ) : null}
          {tabs.value === 'undocumented' ? (
            <CoverageTable<GapRow>
              tableId="mcp-coverage-undocumented"
              ariaLabel={t('mcp.coverage.tabUndocumented')}
              rows={report.undocumented}
              columns={gapColumns}
              searchOf={gapSearch}
              getRowId={gapId}
              defaultSort={{ field: 'name', dir: 'asc' }}
              searchPlaceholder={t('mcp.coverage.searchTools')}
              emptyText={t('mcp.coverage.emptyUndocumented')}
            />
          ) : null}
          {tabs.value === 'exempt' ? (
            <CoverageTable<ExemptionRow>
              tableId="mcp-coverage-exempt"
              ariaLabel={t('mcp.coverage.tabExempt')}
              rows={report.exemptions}
              columns={exemptionColumns}
              searchOf={exemptionSearch}
              getRowId={exemptionId}
              defaultSort={{ field: 'field', dir: 'asc' }}
              searchPlaceholder={t('mcp.coverage.searchOperations')}
              emptyText={t('mcp.coverage.empty')}
            />
          ) : null}
        </>
      ) : null}
    </Stack>
  );
}
