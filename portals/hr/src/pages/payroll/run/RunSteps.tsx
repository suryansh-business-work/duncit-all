import { Chip, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { PayrollRunDetail } from '../queries';

type Step = NonNullable<PayrollRunDetail['approved']>;

function StepLine({ label, step, testId }: Readonly<{ label: string; step: Step; testId: string }>) {
  const { t } = useTranslation();
  const who = step.at ? t('hrOps.payroll.run.stepByAt', { vars: { name: step.by, when: formatDateTime(step.at) } }) : step.by;
  return (
    <Stack spacing={0.25} data-testid={testId}>
      <Typography variant="body2">
        <strong>{label}</strong> {who}
      </Typography>
      {step.note && (
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
          {step.note}
        </Typography>
      )}
    </Stack>
  );
}

/**
 * Who approved, released or last sent the run back, with what they wrote; and,
 * once Finance has released it, how its salaries stand with the bank.
 */
export default function RunSteps({ run }: Readonly<{ run: PayrollRunDetail }>) {
  const { t } = useTranslation();
  const paying = run.status === 'RELEASED' || run.status === 'COMPLETED';
  const summary = run.payout_summary;
  if (!run.approved && !run.released && !run.returned && !paying) return null;
  return (
    <Stack spacing={1.5}>
      {run.returned && <StepLine label={t('hrOps.payroll.run.stepReturned')} step={run.returned} testId="hr-run-step-returned" />}
      {run.approved && <StepLine label={t('hrOps.payroll.run.stepApproved')} step={run.approved} testId="hr-run-step-approved" />}
      {run.released && <StepLine label={t('hrOps.payroll.run.stepReleased')} step={run.released} testId="hr-run-step-released" />}
      {paying && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} data-testid="hr-run-payouts">
          <Chip size="small" color="success" label={t('hrOps.payroll.payouts.paid', { vars: { count: summary.paid } })} />
          <Chip size="small" color="info" label={t('hrOps.payroll.payouts.processing', { vars: { count: summary.processing } })} />
          <Chip size="small" color="error" label={t('hrOps.payroll.payouts.failed', { vars: { count: summary.failed } })} />
          <Chip size="small" label={t('hrOps.payroll.payouts.waiting', { vars: { count: summary.waiting } })} />
          <Chip size="small" color="warning" label={t('hrOps.payroll.payouts.held', { vars: { count: summary.held } })} />
        </Stack>
      )}
    </Stack>
  );
}
