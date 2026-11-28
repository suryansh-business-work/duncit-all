import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { makePayrollAdjustmentSchema, payrollAdjustmentDefaults } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_ADJUSTMENT_TYPES, HR_ADJUSTMENT_TYPE_KEYS, HR_PAYROLL_LIMITS as P, hrOptions } from '@duncit/utils';
import NumberField from '../../../../components/fields/NumberField';
import FormShell from '../../../employees/profile/dialogs/FormShell';
import type { LineAdjustmentFormProps, LineAdjustmentValues } from './line-adjustment.types';

/**
 * A one-off earning or deduction on one salary in a draft run: above zero and
 * to the paisa at most, the shared rules the server re-checks.
 */
export default function LineAdjustmentForm({ currency, onSubmit, onCancel }: Readonly<LineAdjustmentFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makePayrollAdjustmentSchema(t), [t]);
  const methods = useForm<LineAdjustmentValues>({ resolver: zodResolver(schema), defaultValues: payrollAdjustmentDefaults });
  const submit = async (values: LineAdjustmentValues) => {
    const added = await onSubmit(values);
    if (added) methods.reset(payrollAdjustmentDefaults);
    return added;
  };
  return (
    <FormShell methods={methods} onSubmit={submit} onCancel={onCancel} submitLabel={t('hrOps.payroll.adjustment.submit')} testId="hr-line-adjustment-form">
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <RhfTextField
          control={methods.control}
          name="label"
          label={t('hrOps.payroll.adjustment.label')}
          hint={t('hrOps.payroll.adjustment.labelHint')}
          required
          slotProps={{ htmlInput: { maxLength: P.labelMax, 'data-testid': 'hr-line-adjustment-label' } }}
        />
        <RhfSelect control={methods.control} name="type" label={t('hrOps.payroll.adjustment.type')} options={hrOptions(HR_ADJUSTMENT_TYPES, HR_ADJUSTMENT_TYPE_KEYS, t)} />
        <NumberField
          control={methods.control}
          name="amount"
          label={t('hrOps.payroll.adjustment.amount', { vars: { currency } })}
          required
          step={0.01}
          testId="hr-line-adjustment-amount"
        />
        <RhfTextField
          control={methods.control}
          name="note"
          label={t('hrOps.payroll.adjustment.note')}
          slotProps={{ htmlInput: { maxLength: P.noteMax, 'data-testid': 'hr-line-adjustment-note' } }}
        />
      </Box>
    </FormShell>
  );
}
