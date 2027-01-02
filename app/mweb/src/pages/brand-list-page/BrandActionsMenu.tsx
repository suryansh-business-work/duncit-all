import type { ReactNode } from 'react';
import { List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import PauseCircleOutlineRoundedIcon from '@mui/icons-material/PauseCircleOutlineRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import RestoreRoundedIcon from '@mui/icons-material/RestoreRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ResponsiveDialog from '../../components/ResponsiveDialog';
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
  /** The brand's name. */
  title: string;
  items: BrandActionItem[];
  onPick: (key: BrandActionKey) => void;
  onClose: () => void;
}

/** A brand row's menu as a bottom sheet. Mounted only while open. Native twin: BrandActionsSheet. */
export default function BrandActionsMenu({ title, items, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog open onClose={onClose} title={title} bottomSheetOnly testId="brand-actions-menu">
      <List disablePadding>
        {items.map((item) => (
          <ListItemButton
            key={item.key}
            disabled={item.disabled}
            onClick={() => onPick(item.key)}
            sx={{ minHeight: 48, px: 0, color: item.destructive ? 'error.main' : 'text.primary' }}
            data-testid={`brand-action-${item.key}`}
          >
            <ListItemIcon sx={{ color: item.destructive ? 'error.main' : 'primary.main' }}>{ICON[item.key]}</ListItemIcon>
            <ListItemText primary={t(item.label)} slotProps={{ primary: { sx: { fontWeight: 700 } } }} />
          </ListItemButton>
        ))}
      </List>
    </ResponsiveDialog>
  );
}
