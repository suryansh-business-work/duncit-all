import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../../i18n';
import type { ChannelSettings } from '../../types';
import ChannelEventRow from './ChannelEventRow';
import { channelValuesFrom, makeChannelMapSchema, type ChannelMapValues } from './channel-map-form.types';

interface Props {
  settings: ChannelSettings;
  /** Connected OpenWA numbers (session keys); the saved one stays listed even when it is offline. */
  accounts: readonly string[];
  onSubmit: (values: ChannelMapValues) => Promise<void>;
}

/** Which onboarding events also go out on OpenWA, from which number, with which message. */
export default function ChannelMapForm({ settings, accounts, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.channels';
  const schema = useMemo(() => makeChannelMapSchema(t), [t]);
  const defaultValues = useMemo(() => channelValuesFrom(settings), [settings]);
  const choices = useMemo(() => [...new Set([settings.openwa_account, ...accounts].filter(Boolean))], [settings.openwa_account, accounts]);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isDirty, isSubmitting },
  } = useForm<ChannelMapValues>({ resolver: zodResolver(schema), defaultValues });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="channel-map-form">
      <Alert severity="info">{t(`${ns}.intro`)}</Alert>
      {choices.length === 0 && <Alert severity="warning">{t(`${ns}.noAccounts`)}</Alert>}
      <Controller
        name="openwa_account"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            select
            size="small"
            label={t(`${ns}.account`)}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t(`${ns}.accountHint`)}
            slotProps={{ htmlInput: { 'data-testid': 'openwa-account' } }}
            sx={{ maxWidth: 420 }}
          >
            {choices.map((account) => (
              <MenuItem key={account} value={account}>
                {account}
              </MenuItem>
            ))}
          </TextField>
        )}
      />
      {settings.events.map((channel, index) => (
        <ChannelEventRow key={channel.event} index={index} channel={channel} control={control} />
      ))}
      <DuncitButton type="submit" variant="contained" disabled={!isDirty} loading={isSubmitting} sx={{ alignSelf: 'flex-start' }} data-testid="channel-map-save">
        {t('onboardingIntegrations.save')}
      </DuncitButton>
    </Stack>
  );
}
