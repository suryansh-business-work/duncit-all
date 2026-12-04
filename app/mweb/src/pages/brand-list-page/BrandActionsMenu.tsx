import type { ReactNode } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import PauseCircleOutlineRoundedIcon from '@mui/icons-material/PauseCircleOutlineRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import RestoreRoundedIcon from '@mui/icons-material/RestoreRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslation } from '../../i18n/useTranslation';
import type { BrandActionItem, BrandActionKey } from './brand-actions';

const ICON: Readonly<Record<BrandActionKey, ReactNode>> = {
  view: <VisibilityRoundedIcon fontSize="small" />,
  setup: <EditRoundedIcon fontSize="small" />,
  integrations: <LinkRoundedIcon fontSize="small" />,
  products: <Inventory2RoundedIcon fontSize="small" />,
  pause: <PauseCircleOutlineRoundedIcon fontSize="small" />,
  settings: <SettingsRoundedIcon fontSize="small" />,
  'withdraw-deletion': <RestoreRoundedIcon fontSize="small" />,
  delete: <DeleteOutlineRoundedIcon fontSize="small" />,
};

interface Props {
  anchor: HTMLElement | null;
  items: BrandActionItem[];
  onPick: (key: BrandActionKey) => void;
  onClose: () => void;
}

/** A brand's row menu. Native twin: BrandActionsSheet. */
export default function BrandActionsMenu({ anchor, items, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={onClose} data-testid="brand-actions-menu">
      {items.map((item) => (
        <MenuItem
          key={item.key}
          disabled={item.disabled}
          onClick={() => onPick(item.key)}
          sx={item.destructive ? { color: 'error.main' } : undefined}
          data-testid={`brand-action-${item.key}`}
        >
          <ListItemIcon sx={item.destructive ? { color: 'error.main' } : undefined}>{ICON[item.key]}</ListItemIcon>
          <ListItemText>{t(item.label)}</ListItemText>
        </MenuItem>
      ))}
    </Menu>
  );
}
