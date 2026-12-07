import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../../i18n';
import { LIMITS, scopeLabel } from '../../labels';
import CheckList from '../../CheckList';
import { API_CLIENT_DEFAULTS, makeApiClientSchema, type ApiClientValues } from './api-client-form.types';

interface Props {
  scopes: readonly string[];
  onSubmit: (values: ApiClientValues) => Promise<void>;
  onCancel: () => void;
}

/** A new partner API client: its name, the scopes it may use and its rate limit. */
export default function ApiClientForm({ scopes, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.clientForm';
  const schema = useMemo(() => makeApiClientSchema(t, scopes), [t, scopes]);
  const options = useMemo(() => scopes.map((value) => ({ value, label: scopeLabel(t, value) })), [scopes, t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ApiClientValues>({ resolver: zodResolver(schema), defaultValues: API_CLIENT_DEFAULTS });

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="api-client-form" sx={{ pt: 1 }}>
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
            slotProps={{ htmlInput: { maxLength: LIMITS.nameMax, 'data-testid': 'api-client-name' } }}
          />
        )}
      />
      <Controller
        name="scopes"
        control={control}
        render={({ field, fieldState }) => (
          <CheckList
            id="api-client-scope"
            label={t(`${ns}.scopes`)}
            hint={t(`${ns}.scopesHint`)}
            options={options}
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        name="rate_limit_per_minute"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            value={Number.isNaN(field.value) ? '' : field.value}
            onChange={(event) => field.onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
            type="number"
            size="small"
            label={t(`${ns}.rateLimit`)}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t(`${ns}.rateInvalid`, { vars: { min: LIMITS.rateMin, max: LIMITS.rateMax } })}
            slotProps={{ htmlInput: { min: LIMITS.rateMin, max: LIMITS.rateMax, step: 1, 'data-testid': 'api-client-rate' } }}
          />
        )}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting}>
          {t('onboardingIntegrations.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={isSubmitting} data-testid="api-client-submit">
          {t(`${ns}.create`)}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
