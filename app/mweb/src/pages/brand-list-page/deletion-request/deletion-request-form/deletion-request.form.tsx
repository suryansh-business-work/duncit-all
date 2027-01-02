import { useMemo } from 'react';
import { Controller, useController, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { parseISO } from 'date-fns';
import { Alert, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { DELETION_MODES, DELETION_REASON_MAX, deletionDateHint, makeDeletionRequestSchema } from '@duncit/forms/schemas';
import DateField from '../../../../components/DateField';
import RhfTextField from '../../../../forms/components/RhfTextField';
import { fallbackT, type Translate } from '../../../../i18n/fallback';
import { useTranslation } from '../../../../i18n/useTranslation';
import { useDateFormat } from '../../../../utils/dateFormat';
import type { DeletionRequestFormProps, DeletionRequestFormValues } from './deletion-request.types';

const MODE_COPY = {
  WAIT_FOR_ORDERS: { title: 'partners.deletionRequest.modeWaitTitle', body: 'partners.deletionRequest.modeWaitBody' },
  CANCEL_AND_REFUND: { title: 'partners.deletionRequest.modeCancelTitle', body: 'partners.deletionRequest.modeCancelBody' },
} as const;

/** The deletion request rules — @duncit/forms', the same the native sheet and the server hold. */
export const makeDeletionRequestFormSchema = (earliest: string, latest: string, t: Translate = fallbackT) =>
  makeDeletionRequestSchema(t, earliest, latest);

interface DateProps {
  control: Control<DeletionRequestFormValues, unknown, DeletionRequestFormValues>;
  earliest: string;
  latest: string;
}

/** The deletion day, inside the window the server allows. */
function DeletionDateField({ control, earliest, latest }: Readonly<DateProps>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { field, fieldState } = useController({ control, name: 'scheduled_for' });
  return (
    <DateField
      label={t('partners.deletionRequest.dateLabel')}
      value={field.value}
      onChange={field.onChange}
      onBlur={field.onBlur}
      minDate={parseISO(earliest)}
      maxDate={parseISO(latest)}
      required
      error={Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? deletionDateHint(t, { earliest, latest }, formatDate)}
    />
  );
}

/**
 * Delete a live brand: what happens to running orders, the day, and a reason
 * for the Products team (React Hook Form + Zod). Native twin: DeletionRequestForm.
 */
export default function DeletionRequestForm({ earliest, latest, defaultValues, busy, apiError, onSubmit, onCancel }: Readonly<DeletionRequestFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeDeletionRequestFormSchema(earliest, latest, t), [t, earliest, latest]);
  const { control, handleSubmit } = useForm<DeletionRequestFormValues, unknown, DeletionRequestFormValues>({
    defaultValues,
    resolver: zodResolver(schema) as unknown as Resolver<DeletionRequestFormValues, unknown, DeletionRequestFormValues>,
    mode: 'onBlur',
  });

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit(onSubmit)} data-testid="deletion-request-form">
      {apiError && <Alert severity="error" data-testid="deletion-request-error">{apiError}</Alert>}
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <FormControl>
            <FormLabel id="deletion-mode-legend" sx={{ fontWeight: 700, color: 'text.primary' }}>{t('partners.deletionRequest.modeLegend')}</FormLabel>
            <RadioGroup aria-labelledby="deletion-mode-legend" value={field.value} onChange={(e) => field.onChange(e.target.value)}>
              {DELETION_MODES.map((mode) => (
                <FormControlLabel
                  key={mode}
                  value={mode}
                  control={<Radio />}
                  sx={{
                    alignItems: 'flex-start',
                    mt: 1,
                    mx: 0,
                    p: 1.5,
                    border: 1,
                    borderColor: field.value === mode ? 'primary.main' : 'divider',
                    borderRadius: `${radii.lg}px`,
                  }}
                  label={
                    <Stack>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{t(MODE_COPY[mode].title)}</Typography>
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t(MODE_COPY[mode].body)}</Typography>
                    </Stack>
                  }
                />
              ))}
            </RadioGroup>
          </FormControl>
        )}
      />
      <DeletionDateField control={control} earliest={earliest} latest={latest} />
      <RhfTextField
        control={control}
        name="reason"
        label={t('partners.deletionRequest.reasonLabel')}
        hint={t('partners.deletionRequest.reasonHint')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: DELETION_REASON_MAX } }}
      />
      <Stack direction="row" sx={{ gap: 1.5 }}>
        <DuncitButton variant="outlined" fullWidth disabled={busy} onClick={onCancel} data-testid="deletion-request-cancel">
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" color="error" fullWidth loading={busy} data-testid="deletion-request-submit">
          {t('partners.deletionRequest.submit')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
