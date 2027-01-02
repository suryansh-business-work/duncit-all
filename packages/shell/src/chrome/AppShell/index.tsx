import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, GlobalStyles, useMediaQuery } from '@mui/material';
import { ThemeProvider, type Theme } from '@mui/material/styles';
import { Loader, useRouteFocus } from '@duncit/ui';
import { useTranslation } from '../../i18n/useTranslation';
import { useRouteScrollTop } from '../../hooks/useRouteScrollTop';
import { localizeNav, localizeSearchItems } from '../../i18n/localize-nav';
import { AppHeader } from '../AppHeader';
import { StaffChatPanel } from '../../staff-chat';
import { STAFF_CHAT_ROLES } from '../../staff-chat/roles';
import { AppShellNav } from '../AppShellNav';
import { CONTENT_PANEL_SX } from '../shell-layout';
import { AgentLauncher } from '../agent';
import { usePortalAppFeatures } from '../usePortalAppFeatures';
import { FOOTER_STYLES, Taskbar, WorkspaceProvider, withTaskbarClearance } from '../../workspace';
import { BackgroundJobsProvider } from '../../background-jobs';
import { TableToolsProvider } from '../../change-logs/TableToolsProvider';
import { EmailValidationProvider } from '../../email-validation';
import { AppShellMain, MAIN_ID } from './AppShellMain';
import { SkipLink } from './SkipLink';
import { useShellChat } from './useShellChat';
import type { AppShellProps } from './types';

export type { AppShellPortalConfig, AppShellProps } from './types';

/** The unified console layout every portal wraps its authed routes in. */
export function AppShell({
  config,
  nav,
  searchItems,
  rankSearch,
  user,
  onLogout,
  profileTo,
  hasAccess,
  loading,
  onDenied,
  breadcrumbLabelMap,
  tools,
  detailedChangeLogs = false,
  emailValidation = true,
  sidebarHeader,
  headerActions,
  compactPhoneHeader = false,
  children,
}: Readonly<AppShellProps>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Resolved here so the sidebar, the header search, the breadcrumbs and the
  // page title all read the SAME labels — see localizeNav.
  const localizedNav = useMemo(() => localizeNav(nav, t), [nav, t]);
  const localizedSearch = useMemo(() => localizeSearchItems(searchItems, t), [searchItems, t]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobileNav = useCallback(() => setMobileOpen(false), []);
  const { chatOpen, openChat, closeChat, toggleChat } = useShellChat();
  // Phones get the narrow header only on a console that asks for it. Every phone
  // loses the Agent's edge tab.
  const isPhone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const compact = compactPhoneHeader && isPhone;
  const [agentOpen, setAgentOpen] = useState(false);
  const openAgent = useCallback(() => setAgentOpen(true), []);
  const closeAgent = useCallback(() => setAgentOpen(false), []);
  const features = usePortalAppFeatures(config.key);
  const mainRef = useRef<HTMLElement>(null);
  useRouteFocus(mainRef);
  useRouteScrollTop(mainRef);
  // Read ONCE. `roles` is nullable on the session and not on the chat panel's
  // prop, and narrowing it twice would be a second branch saying the same thing
  // — one nobody can reach, because `showChat` below already implies a
  // non-empty array by the time the panel is rendered.
  const roles = user?.roles ?? [];
  const isStaff = roles.some((role) => STAFF_CHAT_ROLES.has(role));
  // The panel is mounted whether or not it shows, so turning chat off has to
  // unmount it here too — otherwise the socket keeps ringing on a console that
  // no longer offers chat.
  const showChat = isStaff && features.chat;

  useEffect(() => {
    if (user && hasAccess === false) {
      onDenied?.();
      navigate('/login?denied=1', { replace: true });
    }
  }, [user, hasAccess, navigate, onDenied]);

  if (loading && !user) {
    return <Loader variant="page" />;
  }

  return (
    /*
      A FIXED viewport, not a growing page.
      With minHeight the document itself scrolled, so nothing inside could have
      a scrollbar of its own: the chat panel was as tall as the page and rode up
      and down with it, and the header went with it. Pinning the shell to the
      viewport gives the page body and the chat one scroller each, which is the
      only way the two can move independently.
      The theme layer stops every drawer opened in here at the taskbar.
    */
    <ThemeProvider theme={withTaskbarClearance}>
    <GlobalStyles styles={FOOTER_STYLES} />
    <WorkspaceProvider enabled={Boolean(user)}>
      <BackgroundJobsProvider enabled={Boolean(user)}>
        <TableToolsProvider enabled={Boolean(user)} detailed={detailedChangeLogs}>
        <EmailValidationProvider enabled={Boolean(user) && emailValidation} portal={config.key ?? ''}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              height: '100dvh',
              overflow: 'hidden',
              bgcolor: 'background.default',
            }}
          >
            <Box sx={{ display: 'flex', flex: 1, minWidth: 0, minHeight: 0 }}>
              <SkipLink targetId={MAIN_ID} label={t('shell.chrome.skipToContent')} />
              <AppShellNav
                name={config.name}
                footerCaption={config.footerCaption}
                nav={localizedNav}
                header={sidebarHeader}
                user={user}
                mobileOpen={mobileOpen}
                onCloseMobile={closeMobileNav}
              />
              <Box sx={CONTENT_PANEL_SX}>
                <AppHeader
                  title={config.fullName ?? config.name}
                  name={config.name}
                  portalKey={config.key}
                  nav={localizedNav}
                  searchItems={localizedSearch}
                  rankSearch={rankSearch}
                  user={user}
                  profileTo={profileTo}
                  onLogout={onLogout}
                  onOpenMobileNav={() => setMobileOpen(true)}
                  tools={tools}
                  chatOpen={chatOpen}
                  onToggleChat={toggleChat}
                  chatEnabled={features.chat}
                  appsEnabled={features.apps}
                  actions={headerActions}
                  compact={compact}
                  onOpenAgent={openAgent}
                />
                <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
                  <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <AppShellMain
                      nav={localizedNav}
                      shortName={config.name}
                      appName={config.fullName ?? config.name}
                      labelMap={breadcrumbLabelMap}
                      mainRef={mainRef}
                    >
                      {children}
                    </AppShellMain>
                  </Box>
                  {/* Mounted whether or not it is showing: the socket that carries an
                      incoming call lives inside it, and a chat that only listens while
                      its sidebar is open is a phone that only rings while you hold it.
                      `open` decides what is on screen; the call window is separate and
                      appears over the page either way. */}
                  {showChat && (
                    <StaffChatPanel
                      open={chatOpen}
                      meId={user?.user_id ?? ''}
                      meName={user?.full_name ?? user?.first_name ?? undefined}
                      // Optional on the panel, which defaults it to []. `showChat`
                      // already implies a matching `roles` array, so the fallback
                      // never applies — but asserting that with `!` tells the reader
                      // nothing the narrowing above did not already do.
                      meRoles={roles}
                      onClose={closeChat}
                      onRequestOpen={openChat}
                    />
                  )}
                </Box>
              </Box>
            </Box>
  
            {/* The taskbar is a ROW of this column, not a bar fixed over the page:
                the content above it is genuinely shorter, so the last line of a long
                table is readable instead of sitting underneath the clock. */}
            <Taskbar onOpenAgent={isPhone && !compact ? openAgent : undefined} />
  
            {/* Every console gets the Agent. Its tab is fixed to an edge; a phone has
                no margin for it to sit in, so there it is offered from the taskbar (or
                from the compact header's menu). What it will actually DO is decided by
                the caller's own roles, server-side. */}
            <AgentLauncher docked={!isPhone} open={agentOpen} onClose={closeAgent} />
          </Box>
        </EmailValidationProvider>
        </TableToolsProvider>
      </BackgroundJobsProvider>
    </WorkspaceProvider>
    </ThemeProvider>
  );
}
