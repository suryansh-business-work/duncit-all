import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import DateTimeField from '../../../components/DateTimeField';
import { momentAt, wallClock } from '../time';

interface Props<V extends FieldValues, Out> {
  control: Control<V, unknown, Out>;
  name: Path<V>;
  label: string;
  /** The earliest it can be. */
  from: Date;
}

/** A moment, picked on the admin's clock and kept as an ISO string. Empty until one is picked. */
export default function MomentField<V extends FieldValues, Out>({ control, name, label, from }: Readonly<Props<V, Out>>) {
  const { t } = useTranslation();
  const format = useDateFormat({ timeZoneAware: true });
  const { field, fieldState } = useController({ control, name });
  const moment: string = field.value;
  const pick = (wall: string) => {
    field.onChange(wall && momentAt(format, new Date(wall)).toISOString());
    // A picker is never left, so what was said of it is looked at again as soon as it holds another moment.
    field.onBlur();
  };

  return (
    <DateTimeField
      required
      label={label}
      value={moment && wallClock(format, new Date(moment)).toISOString()}
      onChange={pick}
      minDateTime={wallClock(format, from)}
      error={Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? t('marketing.campaigns.schedule.zone', { vars: { zone: format.timeZone } })}
    />
  );
}
