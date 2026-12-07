import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import SlackChannelField from '../../../components/SlackChannelField';
import type { SlackChannel } from '../../../lib/slack-queries';
import type { AppBuildApp, AppBuildSettings } from '../queries';
import {
  APP_CHANNELS,
  appBuildSettingsSchema,
  toAppBuildSettingsForm,
  type AppBuildSettingsValues,
  type ChannelField,
} from './app-build-settings.types';

interface Props {
  app: AppBuildApp;
  settings: AppBuildSettings;
  channels: SlackChannel[];
  busy: boolean;
  onSubmit: (values: AppBuildSettingsValues) => void;
}

const FIELD_COPY: Record<ChannelField, { label: string; hint: string }> = {
  android_channel: { label: 'tech.appBuilds.androidChannel', hint: 'tech.appBuilds.channelHint' },
  ios_channel: { label: 'tech.appBuilds.iosChannel', hint: 'tech.appBuilds.channelHint' },
  android_staging_channel: { label: 'tech.appBuilds.androidStagingChannel', hint: 'tech.appBuilds.stagingChannelHint' },
  ios_staging_channel: { label: 'tech.appBuilds.iosStagingChannel', hint: 'tech.appBuilds.stagingChannelHint' },
  crm_channel: { label: 'tech.appBuilds.crmChannel', hint: 'tech.appBuilds.crmChannelHint' },
  crm_staging_channel: { label: 'tech.appBuilds.crmStagingChannel', hint: 'tech.appBuilds.crmStagingChannelHint' },
  venue_channel: { label: 'tech.appBuilds.venueChannel', hint: 'tech.appBuilds.venueChannelHint' },
  venue_staging_channel: { label: 'tech.appBuilds.venueStagingChannel', hint: 'tech.appBuilds.venueStagingChannelHint' },
};

/** The Slack channels one application's builds are announced in. */
export default function AppBuildSettingsForm({ app, settings, channels, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = { channelFormat: t('tech.appBuilds.channelFormat') };
  const { control, handleSubmit, reset } = useForm<AppBuildSettingsValues, any, AppBuildSettingsValues>({
    defaultValues: toAppBuildSettingsForm(app, settings),
    resolver: zodResolver(appBuildSettingsSchema(app, messages)) as unknown as Resolver<AppBuildSettingsValues, any, AppBuildSettingsValues>,
    mode: 'all',
  });

  // Server round-trips (load + save) re-arm the form with what is now stored.
  useEffect(() => {
    reset(toAppBuildSettingsForm(app, settings));
  }, [app, settings, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={2.5}>
        {APP_CHANNELS[app].map((field) => (
          <SlackChannelField
            key={field}
            control={control}
            name={field}
            label={t(FIELD_COPY[field].label)}
            hint={t(FIELD_COPY[field].hint)}
            channels={channels}
            unknownHint={t('tech.appBuilds.channelUnknown')}
          />
        ))}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" loading={busy}>
            {busy ? t('tech.appBuilds.saving') : t('tech.appBuilds.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
