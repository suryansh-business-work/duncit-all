import { useState, type MouseEvent } from 'react';
import { Badge, Popover, Tooltip } from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import NotificationsOffIcon from '@mui/icons-material/NotificationsOff';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PageErrorBoundary } from '@duncit/shell';
import AlertPanel from './AlertPanel';
import { useAlerts } from './useAlerts';

const BADGE_MAX = 99;

/** Where the panel hangs, and what was new when it was opened. */
interface Opened {
  anchor: HTMLElement;
  fresh: ReadonlySet<string>;
}

/** The header's bell: every message, comment and event as it happens, with a sound unless it is muted. */
export default function AlertBell() {
  const { t } = useTranslation();
  const alerts = useAlerts();
  const [opened, setOpened] = useState<Opened | null>(null);
  const { feed, markSeen } = alerts;
  const unread = feed?.unread ?? 0;
  const label = unread > 0 ? t('marketing.alerts.openUnread', { vars: { count: unread } }) : t('marketing.alerts.open');
  const Icon = feed?.prefs.muted ? NotificationsOffIcon : NotificationsIcon;

  const open = ({ currentTarget }: MouseEvent<HTMLElement>) => {
    const fresh = (feed?.items ?? []).filter((alert) => alert.unread);
    setOpened({ anchor: currentTarget, fresh: new Set(fresh.map(({ id }) => id)) });
    return fresh.length > 0 ? markSeen(fresh[0].at) : undefined;
  };

  return (
    <>
      <Tooltip title={label}>
        <DuncitIconButton size="small" onClick={open} aria-label={label} aria-haspopup="dialog" aria-expanded={opened !== null} data-testid="alert-bell">
          <Badge badgeContent={unread} max={BADGE_MAX} color="error">
            <Icon fontSize="small" />
          </Badge>
        </DuncitIconButton>
      </Tooltip>
      <Popover
        open={opened !== null}
        anchorEl={opened?.anchor}
        onClose={() => setOpened(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': t('marketing.alerts.title'), sx: { width: { xs: '100%', sm: 400 }, maxHeight: '80dvh', display: 'flex', flexDirection: 'column' } } }}
      >
        {opened && (
          <PageErrorBoundary>
            <AlertPanel alerts={alerts} fresh={opened.fresh} onClose={() => setOpened(null)} />
          </PageErrorBoundary>
        )}
      </Popover>
    </>
  );
}
