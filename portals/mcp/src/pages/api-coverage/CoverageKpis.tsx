import { Grid } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatCount } from '../../lib/format';
import type { CoverageReport } from './queries';

interface CoverageKpisProps {
  report: CoverageReport | undefined;
  loading: boolean;
}

/** The headline figures: how much of the API an agent reaches, how much of it is described, and what stays out. */
export default function CoverageKpis({ report, loading }: Readonly<CoverageKpisProps>) {
  const { t, locale } = useTranslation();
  const count = (value: number | undefined) => formatCount(value ?? 0, locale);
  const percent = (value: number | undefined) => t('mcp.coverage.percent', { vars: { value: (value ?? 0).toLocaleString(locale) } });
  const tiles = [
    {
      key: 'coverage',
      label: t('mcp.coverage.kpiCoverage'),
      value: percent(report?.coverage_pct),
      hint: t('mcp.coverage.kpiCoverageHint', { vars: { covered: count(report?.covered), eligible: count(report?.eligible) } }),
    },
    {
      key: 'documented',
      label: t('mcp.coverage.kpiDocumented'),
      value: percent(report?.documented_pct),
      hint: t('mcp.coverage.kpiDocumentedHint', { vars: { documented: count(report?.documented), tools: count(report?.tools) } }),
    },
    { key: 'operations', label: t('mcp.coverage.kpiOperations'), value: count(report?.operations), hint: t('mcp.coverage.kpiOperationsHint') },
    { key: 'curated', label: t('mcp.coverage.kpiCurated'), value: count(report?.curated_tools), hint: t('mcp.coverage.kpiCuratedHint') },
    { key: 'exempt', label: t('mcp.coverage.kpiExempt'), value: count(report?.exemptions.length), hint: t('mcp.coverage.kpiExemptHint') },
    { key: 'confirm', label: t('mcp.coverage.kpiConfirm'), value: count(report?.needing_confirmation), hint: t('mcp.coverage.kpiConfirmHint') },
  ];
  return (
    <Grid container spacing={2}>
      {tiles.map((tile) => (
        <Grid key={tile.key} size={{ xs: 6, md: 4, lg: 2 }}>
          <StatCard label={tile.label} value={tile.value} hint={tile.hint} loading={loading} testId={`mcp-coverage-${tile.key}`} />
        </Grid>
      ))}
    </Grid>
  );
}
