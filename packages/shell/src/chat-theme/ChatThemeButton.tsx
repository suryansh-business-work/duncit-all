import { useId, useState } from 'react';
import { Box, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Tooltip } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import SettingsIcon from '@mui/icons-material/Settings';
import { DuncitIconButton } from '@duncit/buttons';
import { CHAT_THEMES, chatBubbleColors, type ChatTheme } from '@duncit/theme';
import { useTranslation } from '../i18n/useTranslation';

/** Written out in full so the translation gate can see each one is used. */
const LABEL: Record<ChatTheme, string> = {
  SOFT: 'shell.chatTheme.soft',
  GREY: 'shell.chatTheme.grey',
  BLUE: 'shell.chatTheme.blue',
  GREEN: 'shell.chatTheme.green',
  PURPLE: 'shell.chatTheme.purple',
  AMBER: 'shell.chatTheme.amber',
  BRAND: 'shell.chatTheme.brand',
};

interface Props {
  theme: ChatTheme;
  onPick: (theme: ChatTheme) => void;
}

/** Chat settings: how one's own messages look, a swatch of each theme with the one in use ticked. */
export function ChatThemeButton({ theme, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const open = anchor !== null;
  const choose = (next: ChatTheme) => {
    setAnchor(null);
    onPick(next);
  };
  return (
    <>
      <Tooltip title={t('shell.chatTheme.settings')}>
        <DuncitIconButton
          aria-label={t('shell.chatTheme.settings')}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
          data-testid="chat-settings"
        >
          <SettingsIcon />
        </DuncitIconButton>
      </Tooltip>
      <Menu id={menuId} anchorEl={anchor} open={open} onClose={() => setAnchor(null)} slotProps={{ list: { 'aria-label': t('shell.chatTheme.title') } }}>
        <ListSubheader role="presentation">{t('shell.chatTheme.title')}</ListSubheader>
        {CHAT_THEMES.map((one) => (
          <MenuItem key={one} role="menuitemradio" aria-checked={one === theme} selected={one === theme} onClick={() => choose(one)} data-testid={`chat-theme-${one}`}>
            <ListItemIcon>
              <Box aria-hidden sx={(mui) => ({ width: 32, height: 20, borderRadius: 1, border: 1, borderColor: 'divider', ...chatBubbleColors(mui, one) })} />
            </ListItemIcon>
            <ListItemText>{t(LABEL[one])}</ListItemText>
            {one === theme && <CheckIcon fontSize="small" aria-hidden />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
