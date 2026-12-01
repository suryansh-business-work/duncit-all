import { useId, useMemo } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Grid, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import DateTimeField from '../../../../components/DateTimeField';
import { SHIFT_UNITS, UNIT_LABEL, rescheduleSchema, rescheduleValues, timeChangeOf, type RescheduleFormProps, type RescheduleFormValues } from './reschedule.types';

/** Moves one or several posts in time: all to one moment, or each by as much. */
export default function RescheduleForm({ count, at, onCancel, onSubmit }: Readonly<RescheduleFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  const schema = useMemo(() => rescheduleSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<RescheduleFormValues, unknown, RescheduleFormValues>({
    defaultValues: rescheduleValues(count, at),
    resolver: zodResolver(schema) as unknown as Resolver<RescheduleFormValues, unknown, RescheduleFormValues>,
  });
  const mode = useWatch({ control, name: 'mode' });
  const busy = formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(timeChangeOf(values)));

  return (
    <Dialog open onClose={busy ? undefined : onCancel} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <form noValidate onSubmit={save} data-testid="planner-reschedule-form">
        <DialogTitle id={titleId}>{t('marketing.planner.rescheduleTitle', { count })}</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ pt: 1 }}>
            <RhfSelect
              control={control}
              name="mode"
              label={t('marketing.planner.rescheduleMode')}
              options={[
                { value: 'TIME', label: t('marketing.planner.modeTime') },
                { value: 'SHIFT', label: t('marketing.planner.modeShift') },
              ]}
            />
            {mode === 'TIME' ? (
              <Controller
                control={control}
                name="at"
                render={({ field, fieldState }) => (
                  <DateTimeField
                    label={t('marketing.planner.newTime')}
                    value={field.value}
                    onChange={field.onChange}
                    minDateTime={new Date()}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message ?? t('marketing.planner.newTimeHint')}
                  />
                )}
              />
            ) : (
              <Grid container spacing={1}>
                <Grid size={{ xs: 6 }}>
                  <RhfTextField control={control} name="amount" type="number" label={t('marketing.planner.shiftBy')} hint={t('marketing.planner.shiftByHint')} />
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <RhfSelect
                    control={control}
                    name="unit"
                    label={t('marketing.planner.shiftUnit')}
                    options={SHIFT_UNITS.map((unit) => ({ value: unit, label: t(UNIT_LABEL[unit]) }))}
                  />
                </Grid>
              </Grid>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="planner-reschedule-save">
            {t('marketing.planner.move')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
