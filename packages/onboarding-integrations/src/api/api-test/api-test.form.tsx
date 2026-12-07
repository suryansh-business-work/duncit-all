import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../../i18n';
import { makeApiTestSchema, type ApiTestValues } from './api-test.types';

interface Props {
  endpointId: string;
  initialParams: string;
  onSubmit: (values: ApiTestValues) => Promise<void>;
}

/** The parameters to send, as JSON, and the Test API button. */
export default function ApiTestForm({ endpointId, initialParams, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeApiTestSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ApiTestValues>({ resolver: zodResolver(schema), defaultValues: { params: initialParams } });

  return (
    <Stack spacing={1.5} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid={`api-test-form-${endpointId}`}>
      <Controller
        name="params"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t('onboardingIntegrations.api.paramsJson')}
            multiline
            minRows={3}
            size="small"
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message}
            slotProps={{ htmlInput: { 'data-testid': `api-test-params-${endpointId}`, spellCheck: false, style: { fontFamily: 'monospace' } } }}
          />
        )}
      />
      <DuncitButton type="submit" variant="contained" startIcon={<PlayArrowIcon />} loading={isSubmitting} sx={{ alignSelf: 'flex-start' }} data-testid={`api-test-run-${endpointId}`}>
        {isSubmitting ? t('onboardingIntegrations.api.testing') : t('onboardingIntegrations.api.test')}
      </DuncitButton>
    </Stack>
  );
}
