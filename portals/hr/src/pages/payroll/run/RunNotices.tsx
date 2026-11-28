import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { PayrollRunDetail } from '../queries';

/**
 * The one thing to know about the run before acting: a draft whose inputs
 * changed must be recomputed before it can be approved; an approved run waits
 * for Finance; a released or paid run is read-only here.
 */
export default function RunNotices({ run }: Readonly<{ run: PayrollRunDetail }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      {run.status === 'DRAFT' && run.needs_recompute && (
        <Alert severity="warning" data-testid="hr-run-needs-recompute">
          <strong>{t('hrOps.payroll.run.needsRecomputeTitle')}</strong> {t('hrOps.payroll.run.needsRecomputeBody')}
        </Alert>
      )}
      {run.status === 'APPROVED' && (
        <Alert severity="info" data-testid="hr-run-waiting-finance">
          {t('hrOps.payroll.run.waitingFinance')}
        </Alert>
      )}
      {(run.status === 'RELEASED' || run.status === 'COMPLETED') && (
        <Alert severity="info" data-testid="hr-run-read-only">
          {t('hrOps.payroll.run.readOnly')}
        </Alert>
      )}
    </Stack>
  );
}
