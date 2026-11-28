import { Controller, type Control } from 'react-hook-form';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { HR_PAYROLL_LIMITS, dateOfDayKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { dayKeyOfPicked, payDateBounds } from './pay-date';
import type { ReleasePayrollValues } from './release-payroll.types';

interface Props {
  control: Control<ReleasePayrollValues>;
  /** Admin-zone today: the earliest day the calendar offers. */
  today: string;
}

/**
 * The pay date, stored as the `YYYY-MM-DD` key the server takes. The calendar
 * only offers today to the release limit ahead; the schema re-checks a typed
 * date, and the server checks it again on its own clock.
 */
export default function PayDateField({ control, today }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="pay_on"
      render={({ field, fieldState }) => (
        <DatePicker
          {...payDateBounds(today)}
          label={t('financePayroll.release.payOn')}
          value={dateOfDayKey(field.value)}
          onChange={(date) => field.onChange(dayKeyOfPicked(date))}
          slotProps={{
            textField: {
              fullWidth: true,
              required: true,
              onBlur: field.onBlur,
              error: !!fieldState.error,
              helperText:
                fieldState.error?.message ??
                t('financePayroll.release.payOnHint', { vars: { max: HR_PAYROLL_LIMITS.releaseAheadDays } }),
            },
          }}
        />
      )}
    />
  );
}
