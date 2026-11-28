import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  payoutsConfigured: boolean;
  /** The signed-in person approved this run in HR. */
  isApprover: boolean;
}

/** Why money cannot move from this page right now, said before anyone presses a button. */
export default function RunNotices({ payoutsConfigured, isApprover }: Readonly<Props>) {
  const { t } = useTranslation();
  if (payoutsConfigured && !isApprover) return null;
  return (
    <Stack spacing={1.5} sx={{ mb: 3 }}>
      {payoutsConfigured ? null : <Alert severity="warning">{t('financePayroll.detail.notConfigured')}</Alert>}
      {isApprover ? <Alert severity="info">{t('financePayroll.detail.approverNotice')}</Alert> : null}
    </Stack>
  );
}
