import { Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { InstalledVersions } from './queries';

interface Props {
  title: string;
  report: InstalledVersions;
  refreshing: boolean;
  onRefresh: () => void;
  onNotify: () => void;
}

/** Why the notify button cannot be pressed, or null when it can. */
export function notifyBlockedKey(report: InstalledVersions): string | null {
  if (!report.can_notify) return 'techMobile.notifyNoPush';
  if (!report.store.live_version) return 'techMobile.notifyNoLive';
  return report.outdated_users > 0 ? null : 'techMobile.notifyNoneOutdated';
}

/** One platform's headline: the live version, the counts, and the one action. */
export default function InstallsHeader({ title, report, refreshing, onRefresh, onNotify }: Readonly<Props>) {
  const { t } = useTranslation();
  const blocked = notifyBlockedKey(report);
  const live = report.store.live_version;
  const refreshLabel = t('techMobile.installsRefresh', { vars: { platform: title } });
  const counts = {
    devices: String(report.devices),
    users: String(report.users),
    outdated: String(report.outdated_users),
    notReported: String(report.not_reported_devices),
    days: String(report.active_days),
  };
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" component="h3" sx={{ mr: 1 }}>
          {title}
        </Typography>
        <Chip
          size="small"
          color={live ? 'success' : 'default'}
          variant={live ? 'filled' : 'outlined'}
          label={live ? t('techMobile.installsLiveVersion', { vars: { version: live } }) : t('techMobile.installsNoLiveVersion')}
        />
        <Tooltip title={refreshLabel}>
          <span>
            <IconButton size="small" onClick={onRefresh} disabled={refreshing} aria-label={refreshLabel}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <DuncitButton
          size="small"
          variant="contained"
          color="warning"
          startIcon={<NotificationsActiveIcon />}
          disabled={blocked !== null}
          onClick={onNotify}
          sx={{ ml: 'auto' }}
          data-testid={`notify-outdated-${report.platform.toLowerCase()}`}
        >
          {t('techMobile.notifyAction', { vars: { users: counts.outdated } })}
        </DuncitButton>
      </Stack>
      <Typography variant="body2">{t('techMobile.installsCounts', { vars: counts })}</Typography>
      {blocked && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(blocked)}
        </Typography>
      )}
    </Stack>
  );
}
