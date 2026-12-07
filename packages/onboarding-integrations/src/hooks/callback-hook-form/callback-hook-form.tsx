import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormControlLabel, Stack, Switch, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../../i18n';
import { eventLabel, LIMITS } from '../../labels';
import type { CallbackHook } from '../../types';
import CheckList from '../../CheckList';
import { hookValuesFrom, makeCallbackHookSchema, type CallbackHookValues } from './callback-hook-form.types';

interface Props {
  hook: CallbackHook | null;
  events: readonly string[];
  onSubmit: (values: CallbackHookValues) => Promise<void>;
  onCancel: () => void;
}

/** Add or edit a callback hook: name, https address, events and on/off. */
export default function CallbackHookForm({ hook, events, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.hookForm';
  const schema = useMemo(() => makeCallbackHookSchema(t, events), [t, events]);
  const options = useMemo(() => events.map((value) => ({ value, label: eventLabel(t, value) })), [events, t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<CallbackHookValues>({ resolver: zodResolver(schema), defaultValues: hookValuesFrom(hook) });

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="callback-hook-form" sx={{ pt: 1 }}>
      <Controller
        name="name"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t(`${ns}.name`)}
            required
            size="small"
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message}
            slotProps={{ htmlInput: { maxLength: LIMITS.nameMax, 'data-testid': 'hook-name' } }}
          />
        )}
      />
      <Controller
        name="url"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t(`${ns}.url`)}
            required
            size="small"
            type="url"
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t(`${ns}.urlHint`)}
            slotProps={{ htmlInput: { 'data-testid': 'hook-url', inputMode: 'url' } }}
          />
        )}
      />
      <Controller
        name="events"
        control={control}
        render={({ field, fieldState }) => (
          <CheckList id="hook-event" label={t(`${ns}.events`)} options={options} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        )}
      />
      <Controller
        name="enabled"
        control={control}
        render={({ field }) => (
          <FormControlLabel
            label={t(`${ns}.enabled`)}
            control={<Switch checked={field.value} onChange={(event) => field.onChange(event.target.checked)} slotProps={{ input: { 'data-testid': 'hook-enabled' } as Record<string, string> }} />}
          />
        )}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting}>
          {t('onboardingIntegrations.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={isSubmitting} data-testid="hook-submit">
          {t('onboardingIntegrations.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
