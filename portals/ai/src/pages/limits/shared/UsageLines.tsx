import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { aiUsd } from '@duncit/utils';
import type { UsageRow } from '../queries';

const SHOWN = 6;

/** A short list of where usage went, biggest first. Nothing when there is none. */
export default function UsageLines({ title, rows }: Readonly<{ title: string; rows: readonly UsageRow[] }>) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="overline">{title}</Typography>
      {rows.slice(0, SHOWN).map((row) => (
        <Stack key={row.key} direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2">{row.name || t('ai.limits.notRecorded')}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
            {`${aiUsd(row.cost_usd)} · ${t('ai.limits.overview.budgetCalls', { count: row.calls })}`}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
