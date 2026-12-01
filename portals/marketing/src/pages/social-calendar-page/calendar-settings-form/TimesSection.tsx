import { useApolloClient } from '@apollo/client/react';
import { Controller, useFieldArray } from 'react-hook-form';
import { format, isValid, parse } from 'date-fns';
import { Grid, Stack, Typography } from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { RhfSelect } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORMS, PLATFORM_LABEL } from '../../social-accounts-page/copy';
import { SOCIAL_SUGGESTED_TIMES, type SuggestedTime } from '../../social-accounts-page/planner/queries';
import { SETTINGS_LIMITS, WEEKDAYS, sameTime, timeValues, type SettingsControl } from './calendar-settings.types';

const CLOCK = 'HH:mm';

const toDate = (time: string): Date | null => (time ? parse(time, CLOCK, new Date()) : null);
/** Half-typed times are not times yet. */
const toTime = (date: Date | null): string => (date && isValid(date) ? format(date, CLOCK) : '');

interface Props {
  control: SettingsControl;
  disabled: boolean;
}

/** When posts go out in a week, for every network or one. The times past posts did best at can be added at once. */
export default function TimesSection({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { fields, append, remove } = useFieldArray({ control, name: 'posting_times' });
  const full = fields.length >= SETTINGS_LIMITS.times;

  const addBest = async () => {
    try {
      const { data } = await client.query<{ socialSuggestedTimes: SuggestedTime[] }>({ query: SOCIAL_SUGGESTED_TIMES, fetchPolicy: 'network-only' });
      const best = (data?.socialSuggestedTimes ?? []).map((item) => timeValues(item));
      const added = best.filter((item) => !fields.some((own) => sameTime(own, item)));
      append(added);
      notify(best.length === 0 ? t('marketing.planner.bestTimesNone') : t('marketing.planner.bestTimesAdded', { count: added.length }), 'info');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return (
    <SectionCard title={t('marketing.planner.sectionTimes')} subtitle={t('marketing.planner.sectionTimesBody')}>
      <Stack spacing={1.5}>
        {fields.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.planner.noTimes')}
          </Typography>
        )}
        {fields.map((row, index) => (
          <Grid key={row.id} container spacing={1} data-testid="settings-time-row">
            <Grid size={{ xs: 12, sm: 4 }}>
              <RhfSelect
                control={control}
                name={`posting_times.${index}.weekday`}
                size="small"
                label={t('marketing.planner.weekday')}
                options={WEEKDAYS.map((key, day) => ({ value: String(day + 1), label: t(key) }))}
                disabled={disabled}
              />
            </Grid>
            <Grid size={{ xs: 5, sm: 3 }}>
              <Controller
                control={control}
                name={`posting_times.${index}.time`}
                render={({ field, fieldState }) => (
                  <TimePicker
                    label={t('marketing.planner.time')}
                    value={toDate(field.value)}
                    onChange={(date) => field.onChange(toTime(date))}
                    disabled={disabled}
                    slotProps={{ textField: { size: 'small', fullWidth: true, error: !!fieldState.error, helperText: fieldState.error?.message } }}
                  />
                )}
              />
            </Grid>
            <Grid size={{ xs: 5, sm: 4 }}>
              <RhfSelect
                control={control}
                name={`posting_times.${index}.platform`}
                size="small"
                label={t('marketing.planner.network')}
                options={[{ value: '', label: t('marketing.planner.everyNetwork') }, ...PLATFORMS.map((platform) => ({ value: platform, label: t(PLATFORM_LABEL[platform]) }))]}
                slotProps={{ inputLabel: { shrink: true } }}
                disabled={disabled}
              />
            </Grid>
            <Grid size={{ xs: 2, sm: 1 }}>
              <DuncitIconButton aria-label={t('marketing.planner.removeItem', { vars: { item: `${t(WEEKDAYS[Number(row.weekday) - 1])} ${row.time}` } })} disabled={disabled} onClick={() => remove(index)}>
                <DeleteOutlineIcon />
              </DuncitIconButton>
            </Grid>
          </Grid>
        ))}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} disabled={disabled || full} onClick={() => append({ weekday: '1', time: '', platform: '' })} data-testid="settings-time-add">
            {t('marketing.planner.addTime')}
          </DuncitButton>
          <DuncitButton size="small" startIcon={<QueryStatsIcon />} disabled={disabled || full} onClick={addBest} data-testid="settings-best-times">
            {t('marketing.planner.bestTimes')}
          </DuncitButton>
        </Stack>
      </Stack>
    </SectionCard>
  );
}
