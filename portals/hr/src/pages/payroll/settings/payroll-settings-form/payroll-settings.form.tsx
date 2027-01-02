import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch } from '@duncit/forms';
import { makePayrollSettingsSchema } from '@duncit/forms/schemas';
import { SectionCard } from '@duncit/ui';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { HR_PAYOUT_MODES, HR_PAY_TIMINGS, HR_PAY_TIMING_KEYS, HR_PAYROLL_LIMITS as P, formatMonthKey, hrOptions } from '@duncit/utils';
import NumberField from '../../../../components/fields/NumberField';
import SaveFormShell from '../../../../components/SaveFormShell';
import { PAYOUT_MODE_KEYS } from '../../labels';
import type { PayrollSettingsRecord } from '../../queries';
import type { PayrollSettingsFormProps, PayrollSettingsFormValues } from './payroll-settings.types';

const valuesOf = (s: PayrollSettingsRecord): PayrollSettingsFormValues => ({
  scheduler_enabled: s.scheduler_enabled,
  pay_timing: s.pay_timing,
  pay_day: s.pay_day,
  draft_lead_days: s.draft_lead_days,
  payout_mode: s.payout_mode,
});

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } };

/**
 * When salaries are paid, whether the scheduler drafts each month's run on its
 * own, and how Finance's payouts go out. Shows whether payouts can run at all.
 */
export default function PayrollSettingsForm({ settings, onSubmit }: Readonly<PayrollSettingsFormProps>) {
  const { t, locale } = useTranslation();
  const schema = useMemo(() => makePayrollSettingsSchema(t), [t]);
  const methods = useForm<PayrollSettingsFormValues>({ resolver: zodResolver(schema), defaultValues: valuesOf(settings) });
  const { control, reset } = methods;
  useEffect(() => reset(valuesOf(settings)), [settings, reset]);
  const upcoming = settings.upcoming;

  return (
    <SaveFormShell methods={methods} onSubmit={onSubmit} testId="hr-payroll-settings-form">
      {!settings.payouts_configured && (
        <Alert severity="warning" data-testid="hr-payroll-payouts-unconfigured">
          {t('hrOps.payroll.settings.payoutsUnconfigured')}
        </Alert>
      )}
      <SectionCard title={t('hrOps.payroll.settings.scheduleTitle')} subtitle={t('hrOps.payroll.settings.scheduleHint')}>
        <RhfSwitch control={control} name="scheduler_enabled" label={t('hrOps.payroll.settings.scheduler')} hint={t('hrOps.payroll.settings.schedulerHint')} />
        <Box sx={{ ...grid, mt: 2 }}>
          <RhfSelect control={control} name="pay_timing" hint={t('hrOps.payroll.settings.payTimingAbout')} label={t('hrOps.payroll.settings.payTiming')} options={hrOptions(HR_PAY_TIMINGS, HR_PAY_TIMING_KEYS, t)} />
          <NumberField
            control={control}
            name="pay_day"
            label={t('hrOps.payroll.settings.payDay')}
            hint={t('hrOps.payroll.settings.payDayHint', { vars: { min: P.payDayMin, max: P.payDayMax } })}
            whole
            testId="hr-payroll-settings-pay-day"
          />
          <NumberField
            control={control}
            name="draft_lead_days"
            label={t('hrOps.payroll.settings.leadDays')}
            hint={t('hrOps.payroll.settings.leadDaysHint')}
            whole
            testId="hr-payroll-settings-lead-days"
          />
          <RhfSelect control={control} name="payout_mode" hint={t('hrOps.payroll.settings.payoutModeAbout')} label={t('hrOps.payroll.settings.payoutMode')} options={hrOptions(HR_PAYOUT_MODES, PAYOUT_MODE_KEYS, t)} />
        </Box>
        {upcoming && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="hr-payroll-upcoming">
            {t('hrOps.payroll.settings.upcoming', {
              vars: { month: formatMonthKey(upcoming.month, locale), draft: formatDay(upcoming.draft_date), pay: formatDay(upcoming.pay_date) },
            })}
          </Typography>
        )}
      </SectionCard>
    </SaveFormShell>
  );
}
