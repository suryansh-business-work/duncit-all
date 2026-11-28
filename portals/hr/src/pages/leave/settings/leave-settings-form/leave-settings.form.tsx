import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Typography } from '@mui/material';
import { makeLeaveSettingsSchema } from '@duncit/forms/schemas';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_LIMITS as L } from '@duncit/utils';
import NumberField from '../../../../components/fields/NumberField';
import SaveFormShell from '../../../../components/SaveFormShell';
import type { LeaveSettingsRecord } from '../../queries';
import type { LeaveSettingsFormProps, LeaveSettingsFormValues } from './leave-settings.types';
import WeekdayChecks from './WeekdayChecks';
import YearStartField from './YearStartField';

const valuesOf = (s: LeaveSettingsRecord): LeaveSettingsFormValues => ({
  weekly_off_days: [...s.weekly_off_days],
  leave_year_start_month: s.leave_year_start_month,
  backdate_days: s.backdate_days,
});

/** Which weekdays are off (leave never counts them), when the leave year starts, and how far back leave may be asked for. */
export default function LeaveSettingsForm({ settings, onSubmit }: Readonly<LeaveSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLeaveSettingsSchema(t), [t]);
  const methods = useForm<LeaveSettingsFormValues>({ resolver: zodResolver(schema), defaultValues: valuesOf(settings) });
  const { control, reset } = methods;
  useEffect(() => reset(valuesOf(settings)), [settings, reset]);
  return (
    <SaveFormShell methods={methods} onSubmit={onSubmit} testId="hr-leave-settings-form">
      <SectionCard title={t('hrOps.leave.settings.title')} subtitle={t('hrOps.leave.settings.currentYear', { vars: { year: settings.current_leave_year } })}>
        <WeekdayChecks control={control} />
        <Box sx={{ display: 'grid', gap: 2, mt: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
          <YearStartField control={control} />
          <NumberField
            control={control}
            name="backdate_days"
            label={t('hrOps.leave.settings.backdate')}
            hint={t('hrOps.leave.settings.backdateHint', { vars: { max: L.backdateMax } })}
            whole
            testId="hr-leave-settings-backdate"
          />
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('hrOps.leave.settings.yearStartNote')}
        </Typography>
      </SectionCard>
    </SaveFormShell>
  );
}
