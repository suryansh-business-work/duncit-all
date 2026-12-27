import { Box, Chip, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import type { StoreComplaint } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { COMPLAINT_STATUS } from './complaintLabels';

/** Where one complaint stands: its answer once it is closed, the date to expect one until then. */
export function ComplaintCard({ complaint }: Readonly<{ complaint: StoreComplaint }>) {
  const { t } = useStoreT();
  const { formatDate } = useDateFormat();
  const status = COMPLAINT_STATUS[complaint.status];
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: `${T.radius.card}px`, p: 2 }} data-testid={`complaint-${complaint.grievance_no}`}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Typography sx={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{complaint.subject}</Typography>
          <Chip size="small" color={status.tone} label={t(status.labelKey)} />
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {t('ecommStore.complaint.raisedOn', { vars: { number: complaint.grievance_no, date: formatDate(complaint.created_at) } })}
        </Typography>
        {status.open ? (
          <Typography variant="body2">{t('ecommStore.complaint.answerBy', { vars: { date: formatDate(complaint.redress_due_at) } })}</Typography>
        ) : (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
            {complaint.resolution}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
