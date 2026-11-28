import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { makeHolidaySchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_LIMITS as L } from '@duncit/utils';
import DayField from '../../../employees/fields/DayField';
import FormShell from '../../../employees/profile/dialogs/FormShell';
import type { HolidayFormProps, HolidayFormValues } from './holiday.types';

/**
 * Add, rename or move a holiday — one per date. Leave already asked for keeps
 * the days it cost.
 */
export default function HolidayForm({ holiday, onSubmit, onCancel }: Readonly<HolidayFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeHolidaySchema(t), [t]);
  const methods = useForm<HolidayFormValues>({ resolver: zodResolver(schema), defaultValues: { date: holiday?.date ?? '', name: holiday?.name ?? '' } });
  return (
    <FormShell methods={methods} onSubmit={onSubmit} onCancel={onCancel} submitLabel={t('hrOps.common.save')} testId="hr-holiday-form">
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 2fr' } }}>
        <DayField name="date" label={t('hrOps.leave.holiday.date')} required testId="hr-holiday-date" />
        <RhfTextField
          control={methods.control}
          name="name"
          label={t('hrOps.leave.holiday.name')}
          required
          slotProps={{ htmlInput: { maxLength: L.holidayNameMax, 'data-testid': 'hr-holiday-name' } }}
        />
      </Box>
    </FormShell>
  );
}
