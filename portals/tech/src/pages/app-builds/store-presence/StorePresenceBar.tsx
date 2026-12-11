import { Alert, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../queries';
import type { MobileStoreBuild, MobileStorePresence } from './queries';

interface Props {
  platform: AppBuildPlatform;
  presence: MobileStorePresence | null;
  loading: boolean;
  onRefresh: () => void;
}

const STORE_KEY: Record<AppBuildPlatform, string> = {
  ANDROID: 'techMobile.storeNameAndroid',
  IOS: 'techMobile.storeNameIos',
};

/**
 * What the store hands out right now, above the Builds table: the version live
 * to everyone and the builds testers have. It is also the legend for the row
 * colours, so the colour is never the only cue.
 */
export default function StorePresenceBar({ platform, presence, loading, onRefresh }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!presence?.configured) return null;
  const store = t(STORE_KEY[platform]);
  const liveLabel = (ref: MobileStoreBuild) =>
    ref.rollout_pct !== null && ref.rollout_pct !== undefined && ref.rollout_pct < 100
      ? t('techMobile.storeRolloutChip', { vars: { store, version: ref.version, pct: String(ref.rollout_pct) } })
      : t('techMobile.storeLiveChip', { vars: { store, version: ref.version } });
  const refresh = (
    <Tooltip title={t('techMobile.storeRefresh', { vars: { store } })}>
      <span>
        <IconButton size="small" onClick={onRefresh} disabled={loading} aria-label={t('techMobile.storeRefresh', { vars: { store } })}>
          <RefreshIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
  if (presence.error && presence.live.length === 0) {
    return (
      <Alert severity="warning" action={refresh} sx={{ mb: 1 }} data-testid="store-presence-error">
        {t('techMobile.storeReadFailed', { vars: { store, error: presence.error } })}
      </Alert>
    );
  }
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 1 }} data-testid="store-presence">
      {presence.live.map((ref) => (
        <Chip key={`live-${ref.track}-${ref.build_number}`} size="small" color="success" label={liveLabel(ref)} />
      ))}
      {presence.live.length === 0 && <Chip size="small" variant="outlined" label={t('techMobile.storeNothingLive', { vars: { store } })} />}
      {presence.testing.map((ref) => (
        <Chip
          key={`testing-${ref.track}-${ref.build_number}`}
          size="small"
          color="warning"
          label={t('techMobile.storeTestingChip', { vars: { version: ref.version, track: ref.track } })}
        />
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('techMobile.storeLegend', { vars: { store } })} · {t('techMobile.storeCheckedAt', { vars: { when: formatDateTime(presence.fetched_at) } })}
      </Typography>
      {refresh}
    </Stack>
  );
}
