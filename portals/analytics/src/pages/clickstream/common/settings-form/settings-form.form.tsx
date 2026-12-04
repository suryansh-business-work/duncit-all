import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import NumberField from '../NumberField';
import { MAX_REASON, MIN_REASON } from '../reason-form';
import { settingsDefaults, settingsSchema, type SettingSpec, type SettingsValues } from './settings-form.types';

interface Props {
  /** Names the form for tests and assistive technology. */
  id: string;
  specs: readonly SettingSpec[];
  current: Readonly<Record<string, unknown>>;
  disabled?: boolean;
  busy: boolean;
  /** Resolves true once saved; false when it failed (and was reported). */
  onSave: (values: SettingsValues) => Promise<boolean>;
}

/** A group of bounded settings (quotas, limits, recording rules, retention) saved together with a reason. */
export default function SettingsForm({ id, specs, current, disabled, busy, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      settingsSchema(specs, {
        range: (min, max) => t('analytics.clickstream.settings.range', { vars: { min, max } }),
        whole: t('analytics.clickstream.settings.whole'),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      }),
    [specs, t]
  );
  const { control, handleSubmit, reset } = useForm<SettingsValues>({ defaultValues: settingsDefaults(specs, current), resolver: zodResolver(schema), mode: 'onSubmit' });
  const save = async (values: SettingsValues) => {
    if (await onSave(values)) reset({ ...values, reason: '' });
  };
  return (
    <form onSubmit={handleSubmit(save)} noValidate data-testid={id}>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' } }}>
          {specs.map((spec) =>
            spec.kind === 'boolean' ? (
              <RhfSwitch<SettingsValues> key={spec.name} control={control} name={spec.name} label={spec.label} hint={spec.hint} disabled={disabled} />
            ) : (
              <NumberField<SettingsValues> key={spec.name} control={control} name={spec.name} label={spec.label} hint={spec.hint} disabled={disabled} min={spec.min} max={spec.max} step={spec.step ?? (spec.kind === 'float' ? 0.01 : 1)} testId={`${id}-${spec.name}`} />
            )
          )}
        </Box>
        <RhfTextField<SettingsValues>
          control={control}
          name="reason"
          required
          disabled={disabled}
          label={t('analytics.clickstream.reason.label')}
          hint={t('analytics.clickstream.reason.hint')}
          slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': `${id}-reason` } }}
        />
        <DuncitButton type="submit" variant="contained" disabled={disabled} loading={busy} sx={{ alignSelf: 'flex-start' }} data-testid={`${id}-save`}>
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
