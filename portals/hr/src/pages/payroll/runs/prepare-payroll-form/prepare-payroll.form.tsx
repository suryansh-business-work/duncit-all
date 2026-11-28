import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Typography } from '@mui/material';
import { makePayrollMonthSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import MonthField from '../../../../components/fields/MonthField';
import FormShell from '../../../employees/profile/dialogs/FormShell';
import type { PreparePayrollFormProps, PreparePayrollValues } from './prepare-payroll.types';

/**
 * Prepare a month's payroll: the server works it out from the pay in force,
 * unpaid leave and reviewed targets. One run per month.
 */
export default function PreparePayrollForm({ defaultMonth, onSubmit, onCancel }: Readonly<PreparePayrollFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makePayrollMonthSchema(t), [t]);
  const methods = useForm<PreparePayrollValues>({ resolver: zodResolver(schema), defaultValues: { month: defaultMonth } });
  return (
    <FormShell methods={methods} onSubmit={onSubmit} onCancel={onCancel} submitLabel={t('hrOps.payroll.prepare.submit')} testId="hr-prepare-payroll-form">
      <Typography variant="body2">{t('hrOps.payroll.prepare.hint')}</Typography>
      <MonthField name="month" label={t('hrOps.payroll.prepare.month')} testId="hr-prepare-payroll-month" />
    </FormShell>
  );
}
