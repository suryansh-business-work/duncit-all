import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { makeLeaveAdjustmentSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_LIMITS as L } from '@duncit/utils';
import NumberField from '../../../../../components/fields/NumberField';
import FormShell from '../FormShell';
import type { LeaveAdjustFormProps, LeaveAdjustFormValues } from './leave-adjust.types';

/**
 * Add days to a leave balance (positive) or take them away (negative), in
 * halves, with the reason the employee's record keeps. Never your own balance.
 */
export default function LeaveAdjustForm({ types, onSubmit, onCancel }: Readonly<LeaveAdjustFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLeaveAdjustmentSchema(t), [t]);
  const methods = useForm<LeaveAdjustFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { leave_type_id: types.length === 1 ? types[0].value : '', days: 1, note: '' },
  });
  return (
    <FormShell methods={methods} onSubmit={onSubmit} onCancel={onCancel} submitLabel={t('hrOps.leave.balance.adjustSubmit')} testId="hr-leave-adjust-form">
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' } }}>
        <RhfSelect control={methods.control} name="leave_type_id" label={t('hrOps.leave.balance.type')} options={types} required />
        <NumberField control={methods.control} name="days" label={t('hrOps.leave.balance.days')} hint={t('hrOps.leave.balance.daysHint')} required step={0.5} testId="hr-leave-adjust-days" />
      </Box>
      <RhfTextField
        control={methods.control}
        name="note"
        label={t('hrOps.leave.balance.note')}
        required
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: L.noteMax, 'data-testid': 'hr-leave-adjust-note' } }}
      />
    </FormShell>
  );
}
