import { useState } from 'react';
import { Checkbox, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canManageChats } from '../../pages/direct-messages/roles';
import { KIND_LABEL, MANAGER_KINDS } from './copy';
import { ALERT_KINDS, type MarketingAlertKind, type MarketingAlertPrefsInput } from './queries';

interface Props {
  off: readonly MarketingAlertKind[];
  busy: boolean;
  onSave: (input: MarketingAlertPrefsInput) => Promise<void>;
}

/** What the bell tells of; each tick is kept as it is made. */
export default function AlertKindsMenu({ off, busy, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const manager = canManageChats(user?.roles);
  const kinds = ALERT_KINDS.filter((kind) => manager || !MANAGER_KINDS.has(kind));
  const label = t('marketing.alerts.settings');
  const toggle = (kind: MarketingAlertKind) => onSave({ off_kinds: off.includes(kind) ? off.filter((one) => one !== kind) : [...off, kind] });
  return (
    <>
      <Tooltip title={label}>
        <DuncitIconButton size="small" aria-label={label} aria-haspopup="menu" aria-expanded={anchor !== null} onClick={(event) => setAnchor(event.currentTarget)} data-testid="alert-kinds">
          <TuneIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {kinds.map((kind) => (
          <MenuItem key={kind} dense role="menuitemcheckbox" aria-checked={!off.includes(kind)} disabled={busy} onClick={() => toggle(kind)} data-testid={`alert-kind-${kind.toLowerCase()}`}>
            <Checkbox size="small" edge="start" checked={!off.includes(kind)} tabIndex={-1} disableRipple slotProps={{ input: { 'aria-hidden': true } }} />
            <ListItemText primary={t(KIND_LABEL[kind])} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
