import { useEffect, useMemo } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { RhfModelSelect, useTranslation } from '@duncit/shell';
import { ACCESS_LEVELS, type AccessLevel } from '../../pages/ask-duncit/shared/accessTypes';
import ChipGroup from '../../pages/ask-duncit/shared/ChipGroup';
import { APPROVALS, buildAskDuncitUserAccessSchema, type AskDuncitUserAccessFormProps, type AskDuncitUserAccessValues } from './ask-duncit-user-access.types';

type AccessResolver = Resolver<AskDuncitUserAccessValues, unknown, AskDuncitUserAccessValues>;
const ALL = '*';

/** One person's access, limits, features and instructions (RHF + Zod). */
export default function AskDuncitUserAccessForm({ initialValues, categories, featureLabels, disabled, submitting, onSubmit, onReset }: Readonly<AskDuncitUserAccessFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitUserAccessSchema(t), [t]);
  const levelLabels = useMemo<Record<AccessLevel, string>>(
    () => ({ ROLE: t('ai.askDuncit.users.levels.ROLE'), READ_ONLY: t('ai.askDuncit.users.levels.READ_ONLY'), BLOCKED: t('ai.askDuncit.users.levels.BLOCKED') }),
    [t]
  );
  const approvalLabels = useMemo(
    () => ({ ROLE: t('ai.askDuncit.users.asRole'), ALWAYS: t('ai.askDuncit.users.always'), RISKY: t('ai.askDuncit.users.onlyRisky') }),
    [t]
  );
  const { control, handleSubmit, reset, formState } = useForm<AskDuncitUserAccessValues, unknown, AskDuncitUserAccessValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as AccessResolver,
    mode: 'onChange',
  });
  const areaMode = useWatch({ control, name: 'area_mode' });
  // Read together: behind an || the validity is only subscribed to after the first
  // change, and Save stayed off until a second one.
  const { isDirty, isValid } = formState;
  useEffect(() => reset(initialValues), [initialValues, reset]);

  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-user-access-form" sx={{ gap: 2.5, pt: 1 }}>
      <RhfTextField control={control} name="access" select label={t('ai.askDuncit.users.level')} fullWidth disabled={disabled}>
        {ACCESS_LEVELS.map((level) => (
          <MenuItem key={level} value={level}>
            {levelLabels[level]}
          </MenuItem>
        ))}
      </RhfTextField>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfTextField control={control} name="area_mode" select label={t('ai.askDuncit.users.areas')} fullWidth disabled={disabled}>
            <MenuItem value="ROLE">{t('ai.askDuncit.users.areasRole')}</MenuItem>
            <MenuItem value="CUSTOM">{t('ai.askDuncit.users.areasCustom')}</MenuItem>
          </RhfTextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfTextField control={control} name="approval" select label={t('ai.askDuncit.users.approval')} fullWidth disabled={disabled}>
            {APPROVALS.map((value) => (
              <MenuItem key={value} value={value}>
                {approvalLabels[value]}
              </MenuItem>
            ))}
          </RhfTextField>
        </Grid>
      </Grid>
      {areaMode === 'CUSTOM' && (
        <Controller
          control={control}
          name="allowed_categories"
          render={({ field, fieldState }) => (
            <ChipGroup
              id="ask-duncit-user-areas"
              label={t('ai.askDuncit.users.areas')}
              options={[{ key: ALL, label: t('ai.askDuncit.control.allCategories') }, ...categories]}
              value={field.value}
              error={fieldState.error?.message}
              disabled={disabled}
              onChange={field.onChange}
            />
          )}
        />
      )}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="messages_per_minute" label={t('ai.askDuncit.users.perMinute')} hint={t('ai.askDuncit.users.blankRole')} fullWidth disabled={disabled} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="messages_per_day" label={t('ai.askDuncit.users.perDay')} hint={t('ai.askDuncit.users.blankRole')} fullWidth disabled={disabled} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="tokens_per_day" label={t('ai.askDuncit.users.tokensPerDay')} hint={t('ai.askDuncit.users.blankRole')} fullWidth disabled={disabled} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </Grid>
      </Grid>
      <RhfModelSelect control={control} name="model" kind="VISION" allowCustom label={t('ai.askDuncit.users.model')} hint={t('ai.askDuncit.users.modelHint')} disabled={disabled} />
      <Controller
        control={control}
        name="disabled_features"
        render={({ field }) => (
          <ChipGroup
            id="ask-duncit-user-features"
            label={t('ai.askDuncit.users.features')}
            hint={t('ai.askDuncit.users.featuresHint')}
            options={featureLabels}
            // Drawn as what stays on; stored as what is off.
            value={featureLabels.map((feature) => feature.key).filter((key) => !field.value.includes(key))}
            disabled={disabled}
            onChange={(on) => field.onChange(featureLabels.map((feature) => feature.key).filter((key) => !on.includes(key)))}
          />
        )}
      />
      <RhfTextField control={control} name="instructions" label={t('ai.askDuncit.users.instructions')} hint={t('ai.askDuncit.users.instructionsHint')} multiline minRows={3} fullWidth disabled={disabled} />
      <RhfTextField control={control} name="note" label={t('ai.askDuncit.users.note')} fullWidth disabled={disabled} />
      <Controller
        control={control}
        name="expires_at"
        render={({ field, fieldState }) => (
          <DateTimePicker
            label={t('ai.askDuncit.users.ends')}
            value={field.value}
            onChange={field.onChange}
            disabled={disabled}
            disablePast
            slotProps={{ field: { clearable: true }, textField: { fullWidth: true, error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? t('ai.askDuncit.users.endsHint') } }}
          />
        )}
      />
      {!disabled && (
        <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 1 }}>
          <DuncitButton onClick={onReset} disabled={submitting}>
            {t('ai.askDuncit.users.reset')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" disabled={submitting || !isDirty || !isValid}>
            {t('ai.askDuncit.save')}
          </DuncitButton>
        </Stack>
      )}
    </Stack>
  );
}
