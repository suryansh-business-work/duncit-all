import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { StatCard } from '@duncit/ui';
import type { CoverageView } from '../queries';
import { pctLabel } from '../shared';

/**
 * Coverage stage by stage: what is eligible (not excluded), mapped to a tool, can run now on the
 * engines of the connected accounts, and was verified against the live gateway (a live check or a
 * real run) — each against what is eligible.
 */
export default function CoverageStages({ coverage: c }: Readonly<{ coverage: CoverageView }>) {
  const { t } = useTranslation();
  const engines = c.engines.length > 0 ? c.engines.join(', ') : t('openwa.coverage.noEngines');
  const cards = [
    { label: t('openwa.coverage.eligible'), value: c.eligible, hint: t('openwa.coverage.eligibleHint', { vars: { count: c.excluded } }) },
    { label: t('openwa.coverage.mapped'), value: pctLabel(c.coverage_pct, t), hint: t('openwa.coverage.mappedHint', { vars: { pct: c.coverage_pct, count: c.missing } }) },
    { label: t('openwa.coverage.executable'), value: pctLabel(c.executable_pct, t), hint: t('openwa.coverage.executableHint', { vars: { pct: c.executable_pct, engines } }) },
    {
      label: t('openwa.coverage.verifiedStage'),
      value: pctLabel(c.verified_pct, t),
      hint: t('openwa.coverage.verifiedHint', { vars: { pct: c.verified_pct, failed: c.failed, pending: c.pending_verification } }),
    },
  ];
  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard label={card.label} value={card.value} hint={card.hint} />
        </Grid>
      ))}
    </Grid>
  );
}
