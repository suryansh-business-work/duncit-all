import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { AppBar, Box, Toolbar, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import AppsIcon from '@mui/icons-material/Apps';
import MenuIcon from '@mui/icons-material/Menu';
import { DuncitIconButton } from '@duncit/buttons';
import { tokens } from '@duncit/theme';
import type { AppNavItem, SearchItem } from '../types';
import { BackgroundJobsIndicator } from '../background-jobs';
import { StaffChatButton } from '../staff-chat/StaffChatButton';
import { STAFF_CHAT_ROLES } from '../staff-chat/roles';
import { AppsDrawer } from './AppsDrawer';
import type { ShellTool } from './AppsDrawer/tools';
import { HeaderAppearance } from './HeaderAppearance';
import { HeaderOverflowMenu } from './HeaderOverflowMenu';
import { HeaderSearch, type SearchRanker } from './HeaderSearch';
import { UserMenu } from './UserMenu';
import type { ShellUser } from './user-display';

export interface AppHeaderProps {
  /** Header brand title linking to '/'. */
  title: string;
  /** Portal short name — avatar/initials fallback. */
  name: string;
  /** `appConfig.key`: the search opens this console's own pages and records without leaving it. */
  portalKey?: string;
  nav: AppNavItem[];
  searchItems?: SearchItem[];
  /** Ranks the header search's results (see HeaderSearch `rank`). */
  rankSearch?: SearchRanker;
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
  /** The narrow header: the portal's buttons, Tasks and the Agent move into one menu and the name may wrap. */
  compact?: boolean;
  /** Opens the Agent from the narrow header's menu. */
  onOpenAgent?: () => void;
}

/** The unified console AppBar: hamburger, brand, global search, mode toggle, account. */
export function AppHeader({
  title,
  name,
  portalKey,
  nav,
  searchItems,
  user,
  profileTo,
  onLogout,
  onOpenMobileNav,
  rankSearch,
  tools,
  chatOpen = false,
  onToggleChat,
  chatEnabled = true,
  appsEnabled = true,
  actions,
  compact = false,
  onOpenAgent,
}: Readonly<AppHeaderProps>) {
  const { t } = useTranslation();
  const [appsOpen, setAppsOpen] = useState(false);
  // Only people who can sign into a staff console have coworkers to chat with,
  // and the server refuses the query to anyone else — so it is not asked.
  const isStaff = (user?.roles ?? []).some((role) => STAFF_CHAT_ROLES.has(role));
  const showChat = isStaff && chatEnabled;

  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ minHeight: `${tokens.size.headerHeight}px !important`, gap: compact ? 0.25 : 1, px: { xs: 1.25, sm: 2 } }}>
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
          <Typography variant="subtitle2" noWrap={!compact} sx={compact ? { lineHeight: 1.2 } : undefined}>
            {title}
          </Typography>
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, display: { xs: 'none', sm: 'flex' }, justifyContent: 'center' }}>
          <HeaderSearch items={searchItems} nav={nav} rank={rankSearch} portalKey={portalKey} />
        </Box>
        <Box sx={{ flex: 1, display: { xs: 'block', sm: 'none' } }} />
        <Box sx={{ display: { sm: 'none' } }}>
          <HeaderSearch variant="icon" items={searchItems} nav={nav} rank={rankSearch} portalKey={portalKey} disableSlashShortcut />
        </Box>
        {compact ? (
          <HeaderOverflowMenu actions={actions} onOpenAgent={onOpenAgent} />
        ) : (
          <>
            {actions}
            <BackgroundJobsIndicator />
          </>
        )}
        {showChat && onToggleChat && <StaffChatButton meId={user?.user_id} open={chatOpen} onToggle={onToggleChat} />}
        {appsEnabled && (
          <Tooltip title={t('shell.chrome.apps')}>
            <DuncitIconButton size="small" onClick={() => setAppsOpen(true)} aria-label={t('shell.chrome.openApps')} data-testid="shell-header-apps">
              <AppsIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        )}
        <HeaderAppearance />
        <UserMenu user={user} fallbackName={name} profileTo={profileTo} onLogout={onLogout} />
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
