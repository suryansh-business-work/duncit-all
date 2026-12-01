import { useDateFormat, useTranslation } from '@duncit/app-settings';
import DateTimeField from '../../../components/DateTimeField';
import { momentAt, wallClock } from '../time';

interface Props {
  label: string;
  /** The moment, ISO; empty while none is picked. */
  value: string;
  onChange: (moment: string) => void;
  required?: boolean;
  error?: string;
  /** Said before the zone it is picked in. */
  hint?: string;
}

/** A moment to come, picked on the admin's clock. What is kept is the moment, wherever the reader is. */
export default function ZonedTimeField({ label, value, onChange, required, error, hint }: Readonly<Props>) {
  const { t } = useTranslation();
  const format = useDateFormat({ timeZoneAware: true });
  const zone = t('marketing.campaigns.schedule.zone', { vars: { zone: format.timeZone } });

  return (
    <DateTimeField
      required={required}
      label={label}
      value={value && wallClock(format, new Date(value)).toISOString()}
      onChange={(wall) => onChange(wall && momentAt(format, new Date(wall)).toISOString())}
      minDateTime={wallClock(format, new Date())}
      error={Boolean(error)}
      helperText={error ?? [hint, zone].filter(Boolean).join(' ')}
    />
  );
}
