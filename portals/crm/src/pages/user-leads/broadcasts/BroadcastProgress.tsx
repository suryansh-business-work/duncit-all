import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { waPercent } from '@duncit/utils';
import type { BroadcastRow } from '../waLeads.gql';

/** How far a bulk send is: what is sent out of who was picked. */
export default function BroadcastProgress({ row }: Readonly<{ row: Pick<BroadcastRow, 'name' | 'sent' | 'total'> }>) {
  const { t } = useTranslation();
  const percent = waPercent(row.sent, row.total);
  return (
    <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
      <LinearProgress
        variant="determinate"
        value={percent}
        aria-label={t('crmWaLeads.broadcast.progressLabel', { vars: { name: row.name } })}
        sx={{ flex: 1, minWidth: 60 }}
      />
      <Typography component="span" variant="caption" sx={{ whiteSpace: 'nowrap' }}>
        {t('crmWaLeads.broadcast.sentOf', { vars: { sent: row.sent, total: row.total } })}
      </Typography>
    </Stack>
  );
}
