import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitIconButton } from '@duncit/buttons';
import { formatMonthKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { RunStatusChip } from '../payroll-chips';
import type { PayrollRunDetail } from '../queries';

/** The run's month and status, with the way back to the runs list. */
export default function RunHeader({ run }: Readonly<{ run: Pick<PayrollRunDetail, 'month' | 'status'> }>) {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
      <DuncitIconButton aria-label={t('financePayroll.detail.back')} onClick={() => navigate('/payroll')}>
        <ArrowBackIcon />
      </DuncitIconButton>
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
            {t('financePayroll.detail.title', { vars: { month: formatMonthKey(run.month, locale) } })}
          </Typography>
          <RunStatusChip status={run.status} />
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('financePayroll.detail.subtitle')}
        </Typography>
      </Box>
    </Stack>
  );
}
