import { useState, type ReactNode } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import SettingsIcon from '@mui/icons-material/Settings';
import CampaignIcon from '@mui/icons-material/Campaign';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import RestoreIcon from '@mui/icons-material/Restore';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { ListingAction, ListingActionKey } from '@duncit/forms/schemas';

interface Props {
  actions: ListingAction[];
  onPick: (key: ListingActionKey) => void;
}

const ICONS: Record<ListingActionKey, ReactNode> = {
  edit: <EditIcon fontSize="small" />,
  settings: <SettingsIcon fontSize="small" />,
  'product-ad': <CampaignIcon fontSize="small" />,
  'brand-ad': <CampaignIcon fontSize="small" />,
  delete: <DeleteOutlineIcon fontSize="small" color="error" />,
  pause: <PauseCircleOutlineIcon fontSize="small" color="warning" />,
  resume: <PlayCircleOutlineIcon fontSize="small" color="success" />,
  'withdraw-deletion': <RestoreIcon fontSize="small" />,
};

/** Per-row 3-dots menu. Lives in a MUI Menu portal, so item clicks never bubble
 * to the table's row-click. */
export default function ProductRowActions({ actions, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      <DuncitIconButton size="small" aria-label={t('partners.listProductsPage.productActions')} aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={(event) => setAnchor(event.currentTarget)}>
        <MoreVertIcon fontSize="small" />
      </DuncitIconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
        {actions.map((action) => (
          <MenuItem
            key={action.key}
            disabled={action.disabled}
            onClick={() => {
              close();
              onPick(action.key);
            }}
            sx={action.danger ? { color: 'error.main' } : undefined}
          >
            <ListItemIcon>{ICONS[action.key]}</ListItemIcon>
            <ListItemText>{action.label}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
