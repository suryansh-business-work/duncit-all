import { Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { ReleaseFigures } from './release-payroll.types';

/** How many salaries releasing pays now and what they come to — the server's own count, held salaries left out. */
export default function ReleaseFiguresSummary({ figures }: Readonly<{ figures: ReleaseFigures }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.5}>
      <InfoRow label={t('financePayroll.release.salaries')} value={String(figures.count)} />
      <InfoRow label={t('financePayroll.release.netTotal')} value={formatMoney(figures.net, { decimals: 2 })} />
      {figures.held > 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('financePayroll.release.heldExcluded', { vars: { count: figures.held } })}
        </Typography>
      ) : null}
    </Stack>
  );
}
