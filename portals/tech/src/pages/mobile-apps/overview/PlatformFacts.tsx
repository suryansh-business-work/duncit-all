import type { ReactNode } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { BUILD_STATUS_COLOR, BUILD_STATUS_KEY, DISTRIBUTION_STATE_COLOR, DISTRIBUTION_STATE_KEY } from '../labels';
import AvailabilitySelect from './AvailabilitySelect';
import type { AppBuildApp } from '@duncit/gql-types';
import type { MobileAppPlatform } from '../queries';

const versionOf = (ref: { version: string; build_number: string }): string =>
  ref.build_number ? `${ref.version} (${ref.build_number})` : ref.version;

/** The newest production push, and when it was made. */
const releaseOf = (release: NonNullable<MobileAppPlatform['latest_release']>): string =>
  release.at ? [versionOf(release), formatDateTime(release.at)].join(' · ') : versionOf(release);

type ConnectionColor = 'default' | 'success' | 'error' | 'warning';

/** Whether the store is set up, and what the last test answered — never more than was checked. */
function connectionChip(platform: MobileAppPlatform): { key: string; color: ConnectionColor } {
  if (!platform.store_configured) return { key: 'techMobile.storeNotConfigured', color: 'warning' };
  if (platform.connection_ok === null || platform.connection_ok === undefined) {
    return { key: 'techMobile.storeNotTested', color: 'default' };
  }
  return platform.connection_ok
    ? { key: 'techMobile.storeConnected', color: 'success' }
    : { key: 'techMobile.storeFailed', color: 'error' };
}

const Row = ({ label, children }: Readonly<{ label: string; children: ReactNode }>) => (
  <InfoRow variant="split" label={label} value={children} />
);

/** One platform of one application: what was built, what went out and what needs someone. */
export default function PlatformFacts({ app, platform }: Readonly<{ app: AppBuildApp; platform: MobileAppPlatform }>) {
  const { t } = useTranslation();
  const android = platform.platform === 'ANDROID';
  const { latest_build: build, latest_release: release } = platform;
  const connection = connectionChip(platform);

  return (
    <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }} data-testid={`platform-facts-${platform.platform.toLowerCase()}`}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        {android ? <AndroidIcon fontSize="small" /> : <AppleIcon fontSize="small" />}
        <Typography variant="subtitle2" component="h3">
          {t(android ? 'techMobile.android' : 'techMobile.ios')}
        </Typography>
      </Stack>
      <Row label={t('techMobile.latestVersion')}>{build ? versionOf(build) : t('techMobile.none')}</Row>
      <Row label={t('techMobile.latestBuild')}>
        {build ? <Chip size="small" color={BUILD_STATUS_COLOR[build.status]} label={t(BUILD_STATUS_KEY[build.status])} /> : t('techMobile.none')}
      </Row>
      <Row label={t('techMobile.latestRelease')}>
        {release ? releaseOf(release) : t('techMobile.none')}
      </Row>
      <Row label={t('techMobile.store')}>
        <Chip size="small" color={connection.color} variant="outlined" label={t(connection.key)} />
      </Row>
      {platform.distribution_state !== 'NOT_REQUIRED' && (
        <Row label={t('techMobile.organizationSetup')}>
          <Chip
            size="small"
            color={DISTRIBUTION_STATE_COLOR[platform.distribution_state]}
            label={t(DISTRIBUTION_STATE_KEY[platform.distribution_state])}
          />
        </Row>
      )}
      <Row label={t('techMobile.availability')}>
        <AvailabilitySelect app={app} platform={platform} />
      </Row>
      <Row label={t('techMobile.openIssues')}>
        <Chip size="small" color={platform.open_issues > 0 ? 'error' : 'default'} label={String(platform.open_issues)} />
      </Row>
    </Stack>
  );
}
