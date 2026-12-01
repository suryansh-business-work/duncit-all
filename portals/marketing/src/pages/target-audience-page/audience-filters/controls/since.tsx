import { Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { isCounted, sinceOptions, wholeDays, type SinceState } from '../since';
import { SMALL, type Bound } from './bind';
import { SingleSelect } from './selects';

/** "In the last 30 days", "never", … — with the number of days asked only where there is one. */
export function SinceSelect({ label, when, days }: Readonly<{ label: string; when: Bound<SinceState>; days: Bound<string> }>) {
  const { t } = useTranslation();
  const problem = wholeDays(days.value) === null;
  return (
    <Stack spacing={1}>
      <SingleSelect label={label} value={when.value} options={sinceOptions(t)} onChange={(value) => when.onChange(value as SinceState)} />
      {isCounted(when.value) && (
        <TextField
          {...SMALL}
          type="number"
          label={t('marketing.targetAudience.since.days', { vars: { label } })}
          value={days.value}
          error={problem}
          helperText={problem ? t('marketing.crmAudience.errors.days') : undefined}
          onChange={(event) => days.onChange(event.target.value)}
        />
      )}
    </Stack>
  );
}
