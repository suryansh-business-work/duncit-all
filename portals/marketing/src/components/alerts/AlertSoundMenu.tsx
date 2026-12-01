import { useState } from 'react';
import { Divider, Menu, MenuItem, Tooltip } from '@mui/material';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import { DuncitIconButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { playMessagePing } from '@duncit/ui';
import type { MarketingAlertMute, MarketingAlertPrefs, MarketingAlertPrefsInput } from './queries';

const MUTES: readonly { mute: MarketingAlertMute; label: string }[] = [
  { mute: 'HOUR', label: 'marketing.alerts.muteHour' },
  { mute: 'EIGHT_HOURS', label: 'marketing.alerts.muteDay' },
  { mute: 'ALWAYS', label: 'marketing.alerts.muteAlways' },
];

interface Props {
  prefs: MarketingAlertPrefs;
  busy: boolean;
  onSave: (input: MarketingAlertPrefsInput) => Promise<void>;
}

/** Whether the bell makes a sound: for how long it does not, and what it sounds like. */
export default function AlertSoundMenu({ prefs, busy, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { muted, muted_until: until } = prefs;
  const silence = until ? t('marketing.alerts.mutedUntil', { vars: { time: formatDateTime(until) } }) : t('marketing.alerts.muted');
  const label = muted ? silence : t('marketing.alerts.soundOn');
  const Icon = muted ? VolumeOffIcon : VolumeUpIcon;
  const choose = (mute: MarketingAlertMute) => {
    setAnchor(null);
    return onSave({ mute });
  };
  return (
    <>
      <Tooltip title={label}>
        <DuncitIconButton size="small" aria-label={label} aria-haspopup="menu" aria-expanded={anchor !== null} disabled={busy} onClick={(event) => setAnchor(event.currentTarget)} data-testid="alert-sound">
          <Icon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {muted && (
          <MenuItem onClick={() => choose('OFF')} data-testid="alert-unmute">
            {t('marketing.alerts.unmute')}
          </MenuItem>
        )}
        {MUTES.map(({ mute, label: key }) => (
          <MenuItem key={mute} onClick={() => choose(mute)} data-testid={`alert-mute-${mute.toLowerCase()}`}>
            {t(key)}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={playMessagePing} data-testid="alert-test-sound">
          {t('marketing.alerts.testSound')}
        </MenuItem>
      </Menu>
    </>
  );
}
