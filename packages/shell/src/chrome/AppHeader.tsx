import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { AppBar, Box, Toolbar, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import AppsIcon from '@mui/icons-material/Apps';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitIconButton } from '@duncit/buttons';
import { tokens, useColorMode } from '@duncit/theme';
import type { AppNavItem, SearchItem } from '../types';
import { BackgroundJobsIndicator } from '../background-jobs';
import { StaffChatButton } from '../staff-chat/StaffChatButton';
import { STAFF_CHAT_ROLES } from '../staff-chat/roles';
import { AppsDrawer } from './AppsDrawer';
import type { ShellTool } from './AppsDrawer/tools';
import { HeaderSearch } from './HeaderSearch';
import { UserMenu } from './UserMenu';
import type { ShellUser } from './user-display';

export interface AppHeaderProps {
  /** Header brand title linking to '/'. */
  title: string;
  /** Portal short name — avatar/initials fallback. */
  name: string;
  nav: AppNavItem[];
  searchItems?: SearchItem[];
  user?: ShellUser;
  profileTo?: string;
  onLogout: () => void;
  /** Opens the temporary drawer below the md breakpoint. */
  onOpenMobileNav: () => void;
  /** Portal-specific entries for the apps drawer, alongside the platform's own. */
  tools?: ShellTool[];
  /** The docked chat panel state, owned by the layout it narrows. */
  chatOpen?: boolean;
  onToggleChat?: () => void;
  /** Off hides the staff-chat button and its apps-drawer entry (Admin setting). */
  chatEnabled?: boolean;
  /** Off hides the apps button and the drawer with it (Admin setting). */
  appsEnabled?: boolean;
  /** The portal's own buttons, before the platform's. */
  actions?: ReactNode;
}

/** The unified console AppBar: hamburger, brand, global search, mode toggle, account. */
export function AppHeader({
  title,
  name,
  nav,
  searchItems,
  user,
  profileTo,
  onLogout,
  onOpenMobileNav,
  tools,
  chatOpen = false,
  onToggleChat,
  chatEnabled = true,
  appsEnabled = true,
  actions,
}: Readonly<AppHeaderProps>) {
  const colorMode = useColorMode();
  const { t } = useTranslation();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  // Only people who can sign into a staff console have coworkers to chat with,
  // and the server refuses the query to anyone else — so it is not asked.
  const isStaff = (user?.roles ?? []).some((role) => STAFF_CHAT_ROLES.has(role));
  const showChat = isStaff && chatEnabled;

  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ minHeight: `${tokens.size.headerHeight}px !important`, gap: 1, px: { xs: 1.25, sm: 2 } }}>
        {mobileSearchOpen ? (
          <>
            <DuncitIconButton size="small" edge="start" onClick={() => setMobileSearchOpen(false)} aria-label={t('shell.chrome.closeSearch')} data-testid="shell-header-close-search">
              <ArrowBackIcon fontSize="small" />
            </DuncitIconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <HeaderSearch
                items={searchItems}
                nav={nav}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the search overlay the user just opened (WCAG 2.4.3)
                autoFocus
                disableSlashShortcut
                onNavigated={() => setMobileSearchOpen(false)}
              />
            </Box>
          </>
        ) : (
          <>
            <DuncitIconButton
              size="small"
              edge="start"
              onClick={onOpenMobileNav}
              data-testid="shell-header-open-nav"
              aria-label={t('shell.chrome.openNav')}
              sx={{ display: { md: 'none' } }}
            >
              <MenuIcon />
            </DuncitIconButton>
            <Box component={RouterLink} to="/" data-testid="shell-header-brand" sx={{ color: 'inherit', textDecoration: 'none', minWidth: 0 }}>
              <Typography variant="subtitle2" noWrap>
                {title}
              </Typography>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0, display: { xs: 'none', sm: 'flex' }, justifyContent: 'center' }}>
              <HeaderSearch items={searchItems} nav={nav} />
            </Box>
            <Box sx={{ flex: 1, display: { xs: 'block', sm: 'none' } }} />
            <DuncitIconButton
              size="small"
              onClick={() => setMobileSearchOpen(true)}
              data-testid="shell-header-open-search"
              aria-label={t('shell.chrome.openSearch')}
              sx={{ display: { sm: 'none' } }}
            >
              <SearchIcon fontSize="small" />
            </DuncitIconButton>
            {actions}
            <BackgroundJobsIndicator />
            {showChat && onToggleChat && (
              <StaffChatButton meId={user?.user_id} open={chatOpen} onToggle={onToggleChat} />
            )}
            {appsEnabled && (
              <Tooltip title={t('shell.chrome.apps')}>
                <DuncitIconButton size="small" onClick={() => setAppsOpen(true)} aria-label={t('shell.chrome.openApps')} data-testid="shell-header-apps">
                  <AppsIcon fontSize="small" />
                </DuncitIconButton>
              </Tooltip>
            )}
            <Tooltip title={`Switch to ${colorMode.mode === 'light' ? 'dark' : 'light'} mode`}>
              <DuncitIconButton size="small" onClick={colorMode.toggle} aria-label={t('shell.chrome.toggleColorMode')} data-testid="shell-header-color-mode">
                {colorMode.mode === 'light' ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}
              </DuncitIconButton>
            </Tooltip>
            <UserMenu user={user} fallbackName={name} profileTo={profileTo} onLogout={onLogout} />
          </>
        )}
      </Toolbar>
      {appsEnabled && (
        <AppsDrawer
          open={appsOpen}
          onClose={() => setAppsOpen(false)}
          extraTools={tools}
          roles={user?.roles}
          onOpenChat={onToggleChat}
          chatEnabled={chatEnabled}
        />
      )}
    </AppBar>
  );
}
