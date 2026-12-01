import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { NUMBER_SETTING_LABEL, SWITCH_SETTING_HINT, SWITCH_SETTING_LABEL } from '../copy';
import { SETTING_LIMITS } from '../limits';
import { useBaseline } from '../useBaseline';
import { sectionSchema, toSectionValues, toSettingsInput, type SectionOutput, type SectionValues, type SettingsFormProps } from './settings.types';

export { sectionSchema, toSectionValues, toSettingsInput, toWeightRows, toWeightValues, weightsSchema } from './settings.types';

/** One section of the settings: its switches, then its numbers with the range each may be in. */
export default function SettingsForm({ settings, keys, readOnly, busy, onSubmit }: Readonly<SettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => sectionSchema(keys, t), [keys, t]);
  const { control, handleSubmit, formState, reset } = useForm<SectionValues, unknown, SectionOutput>({
    defaultValues: toSectionValues(settings, keys),
    resolver: zodResolver(schema) as unknown as Resolver<SectionValues, unknown, SectionOutput>,
    mode: 'onChange',
  });
  // Both are read here: react-hook-form only tracks a flag that was read while rendering.
  const { isValid, isDirty } = formState;
  const locked = readOnly || busy;

  // What the server last answered is the baseline, not a pending edit.
  useBaseline(toSectionValues(settings, keys), reset);

  const submit = handleSubmit(async (values) => {
    await onSubmit(toSettingsInput(values));
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.settings.formLabel')} data-testid="competitor-settings-form">
      <Grid container spacing={2}>
        {keys.switches.map((key) => (
          <Grid key={key} size={12}>
            <RhfSwitch control={control} name={`switches.${key}`} label={t(SWITCH_SETTING_LABEL[key])} hint={t(SWITCH_SETTING_HINT[key])} disabled={locked} />
          </Grid>
        ))}
        {keys.numbers.map((key) => (
          <Grid key={key} size={{ xs: 12, sm: 6, lg: 4 }}>
            <RhfTextField
              control={control}
              name={`numbers.${key}`}
              type="number"
              label={t(NUMBER_SETTING_LABEL[key])}
              hint={t('marketing.competitors.form.between', { vars: { min: String(SETTING_LIMITS[key].min), max: String(SETTING_LIMITS[key].max) } })}
              disabled={locked}
              slotProps={{ htmlInput: { min: SETTING_LIMITS[key].min, max: SETTING_LIMITS[key].max, step: 1 } }}
            />
          </Grid>
        ))}
        {!readOnly && <FormActionsRow busy={busy} disabled={!isValid || !isDirty} submitLabel={t('shell.common.save')} />}
      </Grid>
    </form>
  );
}
