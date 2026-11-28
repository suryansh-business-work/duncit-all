import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { leaveTypeDefaults, makeLeaveTypeSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_ACCRUALS, HR_LEAVE_ACCRUAL_KEYS, HR_LEAVE_LIMITS as L, hrOptions } from '@duncit/utils';
import NumberField from '../../../../components/fields/NumberField';
import FormShell from '../../../employees/profile/dialogs/FormShell';
import type { LeaveTypeRecord } from '../../queries';
import type { LeaveTypeFormProps, LeaveTypeFormValues } from './leave-type.types';

const valuesOf = (type: LeaveTypeRecord | null): LeaveTypeFormValues =>
  type
    ? {
        name: type.name,
        code: type.code,
        paid: type.paid,
        annual_quota: type.annual_quota,
        accrual: type.accrual,
        carry_forward_max: type.carry_forward_max,
        allow_half_day: type.allow_half_day,
        active: type.active,
      }
    : leaveTypeDefaults;

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } };

/** Add or change a leave type. Types are never deleted: switch one off to retire it. */
export default function LeaveTypeForm({ leaveType, onSubmit, onCancel }: Readonly<LeaveTypeFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLeaveTypeSchema(t), [t]);
  const methods = useForm<LeaveTypeFormValues>({ resolver: zodResolver(schema), defaultValues: valuesOf(leaveType) });
  const { control } = methods;
  return (
    <FormShell methods={methods} onSubmit={onSubmit} onCancel={onCancel} submitLabel={t('hrOps.common.save')} testId="hr-leave-type-form">
      <Box sx={grid}>
        <RhfTextField control={control} name="name" label={t('hrOps.leave.type.name')} required slotProps={{ htmlInput: { maxLength: L.nameMax, 'data-testid': 'hr-leave-type-name' } }} />
        <RhfTextField
          control={control}
          name="code"
          label={t('hrOps.leave.type.code')}
          hint={t('hrOps.leave.type.codeHint')}
          required
          slotProps={{ htmlInput: { maxLength: L.codeMax, 'data-testid': 'hr-leave-type-code' } }}
        />
        <NumberField control={control} name="annual_quota" label={t('hrOps.leave.type.quota')} hint={t('hrOps.leave.type.quotaHint')} step={0.5} testId="hr-leave-type-quota" />
        <RhfSelect control={control} name="accrual" label={t('hrOps.leave.type.accrual')} options={hrOptions(HR_LEAVE_ACCRUALS, HR_LEAVE_ACCRUAL_KEYS, t)} />
        <NumberField control={control} name="carry_forward_max" label={t('hrOps.leave.type.carry')} hint={t('hrOps.leave.type.carryHint')} step={0.5} testId="hr-leave-type-carry" />
      </Box>
      <RhfSwitch control={control} name="paid" label={t('hrOps.leave.type.paid')} hint={t('hrOps.leave.type.paidHint')} />
      <RhfSwitch control={control} name="allow_half_day" label={t('hrOps.leave.type.halfDay')} />
      <RhfSwitch control={control} name="active" label={t('hrOps.leave.type.active')} hint={t('hrOps.leave.type.activeHint')} />
    </FormShell>
  );
}
