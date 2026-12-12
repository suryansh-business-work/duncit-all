import { useCallback } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { SLACK_CHANNELS, SLACK_CONFIGURED, type SlackChannel } from '../../../lib/slack-queries';
import { APP_BUILD_SETTINGS, UPDATE_APP_BUILD_SETTINGS, type AppBuildSettings } from '../../app-builds/queries';
import { AppBuildSettingsForm, ReleaseNoticesCard, savesStudioChannels, type AppBuildSettingsValues } from '../../app-builds/settings';
import type { MobileApp } from '../queries';

/** Where this application's builds are announced, and where its release notices go. */
export default function NotificationSettings({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const configured = useQuery<{ slackConfigured: boolean }>(SLACK_CONFIGURED, { fetchPolicy: 'cache-and-network' });
  const isConfigured = configured.data?.slackConfigured === true;
  const channels = useQuery<{ slackChannels: SlackChannel[] }>(SLACK_CHANNELS, { skip: !isConfigured });
  const settingsQuery = useQuery<{ appBuildSettings: AppBuildSettings }>(APP_BUILD_SETTINGS, {
    variables: { app: app.app },
    fetchPolicy: 'cache-and-network',
  });
  const [save, saving] = useMutation(UPDATE_APP_BUILD_SETTINGS);
  // A studio app saves its one pair (app_channel); the member app and Duncit CRM their own settings fields.
  const studio = savesStudioChannels(app.app);

  const onSubmit = useCallback(
    async (values: AppBuildSettingsValues) => {
      try {
        await save({ variables: { input: studio ? { app_channel: { app: app.app, ...values } } : values } });
        notifySuccess(t('tech.appBuilds.saved'));
        await settingsQuery.refetch();
      } catch (err) {
        notifyError(parseApiError(err));
      }
    },
    [save, settingsQuery, t, studio, app.app]
  );

  const settings = settingsQuery.data?.appBuildSettings;
  return (
    <Stack spacing={2}>
      <Card data-testid="build-channels">
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="subtitle1" component="h2">
              {t('techMobile.buildChannels')}
            </Typography>
            {!configured.loading && !isConfigured && <Alert severity="warning">{t('tech.appBuilds.slackNotConfigured')}</Alert>}
            {isConfigured && !settings && <Skeleton height={140} data-testid="channels-loading" />}
            {isConfigured && settings && (
              <AppBuildSettingsForm
                app={app.app}
                settings={settings}
                channels={channels.data?.slackChannels ?? []}
                busy={saving.loading}
                onSubmit={onSubmit}
              />
            )}
          </Stack>
        </CardContent>
      </Card>
      <ReleaseNoticesCard app={app.app} />
    </Stack>
  );
}
