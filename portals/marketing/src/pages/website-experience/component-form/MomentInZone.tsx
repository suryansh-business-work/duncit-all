import { useController, useFormContext, useWatch } from 'react-hook-form';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import DateTimeField from '../../../components/DateTimeField';
import { momentAt, wallClock } from '../../campaigns/time';
import { asText } from '../registry';
import type { ExperienceFormValues } from '../types';
import { asPath } from './names';

interface Props {
  /** Where the moment is kept in the form. */
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  /** It may be left empty again. */
  clearable?: boolean;
}

/** A moment, picked on the clock of the record's own time zone and kept as an ISO string. Empty until one is picked. */
export default function MomentInZone({ name, label, hint, required, clearable = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const timezone = useWatch({ control, name: 'timezone' });
  const format = useDateFormat({ timeZoneAware: true, timeZone: timezone });
  const { field, fieldState } = useController({ control, name: asPath(name) });
  const moment = asText(field.value);
  const zone = t('marketing.websiteExperience.inZone', { vars: { zone: format.timeZone } });

  const pick = (wall: string) => {
    field.onChange(wall && momentAt(format, new Date(wall)).toISOString());
    // A picker is never left, so what was said of it is looked at again as soon as it holds another moment.
    field.onBlur();
  };

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
      <DateTimeField
        label={label}
        required={required}
        value={moment && wallClock(format, new Date(moment)).toISOString()}
        onChange={pick}
        error={Boolean(fieldState.error)}
        helperText={fieldState.error?.message ?? [hint, zone].filter(Boolean).join(' ')}
      />
      {clearable && moment && (
        <DuncitButton size="small" aria-label={t('marketing.websiteExperience.clearMoment', { vars: { field: label } })} onClick={() => pick('')}>
          {t('shell.common.clear')}
        </DuncitButton>
      )}
    </Stack>
  );
}
