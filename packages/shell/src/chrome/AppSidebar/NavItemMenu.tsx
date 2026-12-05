import { useState, type MouseEvent } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { useNavigate } from 'react-router';
import { DuncitIconButton } from '@duncit/buttons';
import { tokens } from '@duncit/theme';
import { useTranslation } from '../../i18n/useTranslation';
import type { NavMenuAction } from '../../types';
import { AppIcon } from '../AppIcon';

interface Props {
  /** The entry's own name, so the button is read out as "More for Instagram". */
  label: string;
  actions: readonly NavMenuAction[];
  /** Called after a choice that opened a page (closes the temporary drawer). */
  onNavigate?: () => void;
}

/**
 * The three-dot button beside a nav entry's count, and its menu: what can be
 * done about the waiting work without opening the page first. It sits beside
 * the link, never inside it, so the link keeps one name and one action.
 */
export function NavItemMenu({ label, actions, onNavigate }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  const pick = (action: NavMenuAction) => {
    close();
    if (action.to) {
      navigate(action.to);
      onNavigate?.();
    }
    action.onSelect?.();
  };

  return (
    <>
      <DuncitIconButton
        size="small"
        aria-label={t('shell.nav.moreFor', { vars: { label } })}
        aria-haspopup="menu"
        aria-expanded={anchor ? true : undefined}
        onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
        data-testid="shell-nav-menu"
        sx={{ color: 'text.secondary', '& .MuiSvgIcon-root': { fontSize: tokens.size.icon.sm } }}
      >
        <MoreVertIcon />
      </DuncitIconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={close} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {actions.map((action) => (
          <MenuItem key={action.key} onClick={() => pick(action)} data-testid={`shell-nav-menu-${action.key}`}>
            {action.icon && (
              <ListItemIcon>
                <AppIcon name={action.icon} fontSize="small" />
              </ListItemIcon>
            )}
            <ListItemText primary={action.label} slotProps={{ primary: { variant: 'body2' } }} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
