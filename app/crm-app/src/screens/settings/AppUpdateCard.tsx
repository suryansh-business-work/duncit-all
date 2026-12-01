import { useState } from 'react';
import { Linking, Platform } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import {
  installedApp,
  installUrl,
  latestBuildHere,
  updateState,
  type LatestBuild,
} from '@/features/app-settings/appUpdate';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { CrmAppLatestBuildsDocument } from '@/graphql/crmAppSettings';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

const NO_VARS = {};
const SCOPE = 'crm-app/AppUpdateCard';

/** "Version 1.0.0 · Build 5120 · 48.2 MB", as the portal's Download page writes a build. */
function buildLine(t: Translate, build: LatestBuild): string {
  const size = build.artifacts.find((file) => file.kind !== 'AAB')?.size_mb;
  return [
    t('crm.downloadApp.version', { vars: { version: build.version } }),
    build.build_number ? t('crm.downloadApp.build', { vars: { build: build.build_number } }) : '',
    size ? t('crm.downloadApp.size', { vars: { size: size.toFixed(1) } }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function LatestBuildDetails({ build }: Readonly<{ build: LatestBuild }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const state = updateState(installedApp(), build);
  const url = installUrl(build);

  const download = async (address: string) => {
    setFailed(false);
    try {
      await Linking.openURL(address);
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'download', { error });
      setFailed(true);
    }
  };

  return (
    <YStack gap="$2">
      {state === 'newer' ? (
        <StatusBox tone="info" message={t('crmApp.update.available')} testID="app-update-newer" />
      ) : null}
      {state === 'current' ? (
        <Text color="$success" fontWeight="600" testID="app-update-current">
          {t('crmApp.update.current')}
        </Text>
      ) : null}
      <Text color="$muted" fontSize="$2">
        {t('crmApp.update.latest')}
      </Text>
      <Text testID="app-update-latest">{buildLine(t, build)}</Text>
      {build.created_at ? (
        <Text color="$muted" fontSize="$2">
          {t('crm.downloadApp.builtOn', { vars: { date: displayDateTime(build.created_at) } })}
        </Text>
      ) : null}
      {url && state !== 'current' ? (
        <XStack>
          <DuncitButton
            label={t('crm.downloadApp.download')}
            onPress={() => fireAndForget(download(url), logs.crmApp, SCOPE, 'download')}
            variant={state === 'newer' ? 'solid' : 'outline'}
            icon={
              <MaterialIcons
                name="file-download"
                size={MOBILE.iconSm}
                color={state === 'newer' ? theme.onPrimary?.val : theme.accentText?.val}
              />
            }
            testID="app-update-download"
          />
        </XStack>
      ) : null}
      {/* An iPhone cannot install the file: it updates through TestFlight. */}
      {Platform.OS === 'ios' && state !== 'current' ? (
        <Text color="$muted" fontSize="$2" testID="app-update-ios">
          {t('crm.downloadApp.iosStep2')}
        </Text>
      ) : null}
      {failed ? (
        <Text color="$danger" role="alert" testID="app-update-failed">
          {t('crmApp.update.openFailed')}
        </Text>
      ) : null}
    </YStack>
  );
}

/**
 * Settings › App version: what is installed and the newest build CI has made
 * for this phone and this environment, with its download. Says "newer" only
 * when the two can be told apart.
 */
export function AppUpdateCard() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppLatestBuildsDocument, NO_VARS);
  const downloads = query.data?.crmAppDownload;
  const build = downloads ? latestBuildHere(downloads) : null;
  return (
    <Card title={t('crmApp.update.title')} testID="app-update">
      <Text testID="app-update-installed">
        {t('crmApp.update.installed', { vars: { version: installedApp().version } })}
      </Text>
      {downloads ? null : (
        <StateView
          inline
          loading={query.loading}
          error={query.error ? t('crm.downloadApp.loadFailed') : null}
          onRetry={() => fireAndForget(query.refetch(), logs.crmApp, SCOPE, 'refetch')}
        />
      )}
      {build ? <LatestBuildDetails build={build} /> : null}
      {downloads && !build ? (
        <Text color="$muted" testID="app-update-none">
          {t('crm.downloadApp.noBuild')}
        </Text>
      ) : null}
    </Card>
  );
}
