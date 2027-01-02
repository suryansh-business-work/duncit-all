/**
 * @duncit/shell — the shared Duncit console Shell.
 *
 * `mountPortal(opts)` bootstraps the common provider stack (Apollo, user/session,
 * theme + color mode, MUI localization, Google OAuth, router, portal-mode gating,
 * log shipping). Each portal supplies only its route tree + a few config values.
 * The light/dark `useColorMode` hook is re-exported so portals read it from one
 * place instead of a local color-mode context.
 *
 * The chrome (AppShell header/sidebar/breadcrumbs, HeaderSearch, AuthSplitLayout)
 * also lives here now — portals wrap their authed routes in `<AppShell>` and pass
 * their existing `appConfig` values instead of carrying local copies.
 */
export { mountPortal } from './mountPortal';
export {
  mountWelcomePortal,
  resolvePortalGraphqlUrl,
  WelcomePage,
  type MountWelcomePortalOptions,
  type PortalBuildEnv,
} from './mountWelcomePortal';
export { PortalBranding } from './PortalBranding';
export type { MountPortalOptions, PortalBootConfig, AppConfig, AppModule, AppNavItem, NavBadge, NavMenuAction, SearchItem } from './types';
export { useColorMode, type AccentColors } from '@duncit/theme';

// Unified chrome.
export { AppShell, type AppShellProps, type AppShellPortalConfig } from './chrome/AppShell';
export { PortalAppShell, type PortalAppShellProps } from './chrome/PortalAppShell';
// The socket.io origin of a portal API (for consoles that stream their own events).
export { socketOrigin } from './lib/socket-origin';
export { AppHeader, type AppHeaderProps } from './chrome/AppHeader';
export { HeaderSearch, deriveSearchItems, type HeaderSearchProps, type SearchRanker } from './chrome/HeaderSearch';
export { matchPages } from './chrome/global-search/page-match';
export { PORTAL_PAGES } from './chrome/global-search/portal-pages.generated';
export { AppSidebar, type AppSidebarProps } from './chrome/AppSidebar';
export { SidebarUserCard, type SidebarUserCardProps } from './chrome/AppSidebar/SidebarUserCard';
export { NavCountBadge, NavBadgeTooltip } from './chrome/AppSidebar/NavCountBadge';
export {
  AppBreadcrumbs,
  BreadcrumbProvider,
  useSetBreadcrumbs,
  type AppBreadcrumbsProps,
  type BreadcrumbNavItem,
  type Crumb,
} from '@duncit/breadcrumb';
export { AppIcon } from './chrome/AppIcon';
// The taskbar's height as CSS, for anything fixed to the bottom of the viewport.
export { aboveFooter, FOOTER_HEIGHT_VAR } from './workspace/footer';
// A console's own fast results at the top of the header search.
export { SearchExtraProvider, type SearchExtraHit, type SearchExtraSource } from './chrome/global-search/search-extra';
export { AskBotPanel } from './chrome/ask-bot/AskBotPanel';
export { ASK_BOTS, ASK_BOT_CHAT } from './chrome/ask-bot/queries';
// The console-wide request bar. `mountPortal` already mounts it; exported for
// the surfaces that build their own root, and for the tests.
export { GlobalProgress } from './chrome/GlobalProgress';
export { getInFlightRequests, subscribeRequests, trackingFetch } from './lib/request-progress';
// The apps drawer behind the header's nine dots, and the file manager it opens.
export { AppsDrawer, useShellTools, type ShellTool } from './chrome/AppsDrawer';
export { FileManagerDialog } from './file-manager';
// Server-side background work (bulk deletes): the header's progress and the grids' delete controls.
export {
  BackgroundJobsIndicator,
  BackgroundJobsProvider,
  useBackgroundJobs,
  type BackgroundJob,
  type BackgroundJobsApi,
  type BackgroundJobsProviderProps,
  type BackgroundJobStatus,
} from './background-jobs';
export { StaffChatPanel } from './staff-chat';
// Email validation in every console: AppShell mounts the provider; pages can place the button or reuse the result view.
export {
  EmailCheckList,
  EmailValidateButton,
  EmailValidationProvider,
  EmailValidationResult,
  EmailVerdictChip,
  EMAIL_VALIDATION_RESULT_FIELDS,
  useEmailValidation,
  type EmailValidationResultData,
} from './email-validation';
export { StaffChatButton } from './staff-chat/StaffChatButton';
// One microphone / speaker / camera list with a "System default" row; the CRM call window reuses it.
export { default as DevicePicker } from './staff-chat/devices/DevicePicker';
// The console taskbar and the per-user desk behind it. AppShell mounts both;
// these are exported so a portal that lays out its own chrome, and the tests,
// can reach the same registry rather than starting a second one.
export {
  ABOVE_TASKBAR_HEIGHT,
  Taskbar,
  WorkspaceProvider,
  describeZone,
  deviceTimeZone,
  formatGmtOffset,
  supportedTimeZones,
  useWorkspace,
  useWorkspaceWindow,
  withSeconds,
  zoneChoices,
  type AgentDock,
  type DockEdge,
  type WorkspaceProviderProps,
  type WorkspaceWindow,
  type WorkspaceWindowHandle,
  type ZoneChoice,
} from './workspace';
// A window that floats over the page — dragged by its bar, resized from its
// corner, minimised to the taskbar. Reel Studio pops its panes out into these.
export { default as FloatingWindow, type FloatingWindowProps, type WindowRect } from './floating-window';
export { ShellRuntimeProvider, useShellRuntime, type ShellRuntime } from './lib/runtime';
export { UserMenu, type UserMenuProps } from './chrome/UserMenu';
// A screen that moved to another console: sends an old bookmark on to it.
export { MovedToConsole, type MovedToConsoleProps } from './chrome/MovedToConsole';
export { ProfilePage } from './chrome/ProfilePage';
// Event Requests — the partner's list (Partners portal) and staff's (Venues /
// Hosts consoles) of what members asked for when nothing was coming up.
export {
  EventRequestsPage,
  type EventRequestsPageProps,
  type EventRequestRow,
  type EventRequestScope,
  type EventRequestTarget,
} from './event-requests';
// The Learning player — video, controls, subtitles, speed, EN/HI audio, chapters,
// playlist and watched marks — one copy for the Partners app and the Learning console.
export {
  DOWNLOAD_LEARNING,
  rowInLanguage,
  saveLink,
  LEARNING_CAPTIONS,
  LEARNING_PAGE_SIZE,
  LearningChapters,
  LearningCountChips,
  LearningDownloadMenu,
  LearningMiniPlayerHost,
  LearningPlayer,
  LearningShareMenu,
  LearningShareButtons,
  LearningWatch,
  MARK_LEARNING_WATCHED,
  RECORD_LEARNING_PLAY,
  RECORD_LEARNING_SHARE,
  REPORT_LEARNING_HEARTBEAT,
  compactCount,
  learningKeyHandler,
  useLearningHeartbeat,
  useLearningList,
  type DownloadLearningData,
  type LearningCaptionsData,
  type LearningChapter,
  type LearningCounts,
  type LearningDownloadMenuProps,
  type LearningHeartbeatInput,
  type LearningHeartbeatOptions,
  type LearningLanguageVersion,
  type LearningMiniPlayerHostProps,
  type LearningMyProgress,
  type LearningRendition,
  type LearningShareMenuProps,
  type LearningShareButtonsProps,
  type LearningWatchTab,
  type LearningKeyActions,
  type LearningList,
  type LearningListSource,
  type LearningPlayerProps,
  type LearningPlaylistCopy,
  type LearningVideo,
  type LearningVideoPage,
  type LearningWatchCopy,
  type LearningWatchProps,
  type MarkLearningWatchedData,
  type RecordLearningPlayData,
  type RecordLearningShareData,
  type ReportLearningHeartbeatData,
} from './learning-player';
// The thread under a Learning (comments, replies, likes, shares, moderation) and the
// like / save / share / download bar under its player.
export {
  ADD_LEARNING_COMMENT,
  LEARNING_COMMENT_FIELDS,
  LEARNING_COMMENT_LIST,
  LEARNING_ENGAGEMENT_FIELDS,
  RECORD_LEARNING_COMMENT_SHARE,
  RECORD_ENGAGEMENT_SHARE,
  TOGGLE_LEARNING_COMMENT_LIKE,
  TOGGLE_ENGAGEMENT_LIKE,
  TOGGLE_ENGAGEMENT_SAVE,
  LearningComments,
  LearningEngagementBar,
  commentShareLink,
  type LearningCommentItem,
  type LearningCommentPage,
  type LearningCommentSort,
  type LearningCommentsProps,
  type LearningEngagementBarProps,
  type LearningEngagementSource,
} from './learning-comments';
// Ask AI over the Learning videos a person may watch: a chat whose answers cite the moment of the video they came from.
export {
  ASK_LEARNING_AI,
  CLEAR_LEARNING_AI_THREAD,
  LEARNING_AI_THREAD,
  LearningAskAi,
  type LearningAskAiProps,
  type LearningAskSource,
} from './learning-ask';
// Studio Options — the Venues, Hosts, Club Admins and Products consoles show or
// hide each option of their studio in the Partner app, mWeb and native.
export { StudioOptionFlagsPage, type StudioOptionFlagsPageProps } from './studio-flags';
// Banner kit + Banners — what a venue's or a host's pod banners are made from,
// and making a pod's Instagram carousel from it (Partners, Venues, Hosts, Onboarding).
export {
  BannerKitPanel,
  PodBannersPanel,
  type BannerKitEntity,
  type BannerKitMode,
  type BannerKitPanelProps,
  type BannerPod,
  type PodBannersPanelProps,
} from './banner-kit';
export { AuthSplitLayout, type AuthSplitLayoutProps } from './chrome/AuthSplitLayout';
export type { ShellUser } from './chrome/user-display';

// Shared helpers the portals previously carried as identical copies.
export { useBranding, type BrandingSummary } from './hooks/useBranding';
export { useScrollUpHistory, type ScrollUpHistoryOptions } from './hooks/useScrollUpHistory';
export { useRouteScrollTop, isChatPath } from './hooks/useRouteScrollTop';
export { useFullscreen, useWakeLock } from './hooks/useScreenControls';
export { createSession, SUPER_ROLE, type PortalSession } from './lib/session';
export { createPortalRuntime, type PortalRuntime } from './lib/portal-runtime';
export { createApolloClient, apolloErrorLink, type CreateApolloClientOptions } from './lib/apollo';
// For the calls that are not GraphQL (uploads, voice): they name their console the same way.
export { APP_HEADER, SURFACE_HEADER } from '@duncit/user-core';
export { getSafeRedirectPath, redirectPathFromLocation, type RedirectLocation } from './lib/redirect';
export { parseEnvRoles } from './lib/env-roles';
// The Google OAuth client id the server resolves from the Tech portal env store.
export { getGoogleClientId, setGoogleClientId, loadGoogleClientId } from './lib/google-client-id';

// Auth route guard + `authed()` route-table helper (previously in every App.tsx).
export { RequireAuth, createAuthed, type RequireAuthProps, type CreateAuthedOptions } from './auth/RequireAuth';
export { PageErrorBoundary } from './auth/PageErrorBoundary';

// Security Verification: the screen between a console sign-in and the console, and
// the map the Tech portal's login-verification log opens a record with.
export { SecurityLocationMap, type SecurityLocationMapProps } from './security-verification';

// The login page every console previously hand-rolled (wraps user-context's LoginScreen).
export { PortalLoginPage } from './portal-login';
export type { PortalLoginAppConfig, PortalLoginPageProps, PortalLoginSession } from './portal-login';

// The shared welcome dashboard + "Your account" card (previously 5 identical portal copies).
export { AccountSummaryCard, type AccountSummaryUser } from './dashboard/AccountSummaryCard';
export { DashboardHeading } from './dashboard/DashboardHeading';
export { WelcomeDashboard, type WelcomeDashboardProps } from './dashboard/WelcomeDashboard';

// Test-only provider so portal tests that used local ColorModeContext shims keep working.
export { ColorModeProvider, type ColorModeProviderProps } from './test/ColorModeProvider';
export { ProfileLanguage } from './chrome/ProfileLanguage';
export { fallbackT, SHELL_FALLBACK, SHELL_FALLBACK_FLAT, type Translate } from './i18n/fallback';
// Portals translate through the shell's wrapper so the bundled fallback is
// always supplied — a portal importing @duncit/app-settings directly would have
// to repeat that argument at every call site.
export { useTranslation } from './i18n/useTranslation';
export { CHAT_THEME, ChatThemeButton, ChatThemeContext, SAVE_CHAT_THEME, useChatBubble, useChatTheme, type ChatTheme } from './chat-theme';
// Re-exported so a detail page can name the tab after what it is showing (a
// ticket's subject, a user's name) without reaching past the shell. The shell
// already titles every routed page from the breadcrumb; this is the override.
export { usePageMeta, type PageMetaInput } from '@duncit/app-settings';

// A brand's details page — the activity log and sales analytics both the
// Partners portal (brand owner) and the Products portal (staff) show.
export {
  BrandLogsPanel,
  renderChangeLogField,
  renderChangeLogNew,
  renderChangeLogOld,
  type ChangeLogValueRow,
  BrandAnalyticsPanel,
  BrandAnalyticsReport,
  BRAND_ANALYTICS,
  BRAND_ANALYTICS_WINDOWS,
  BRAND_CHANGE_LOGS_TABLE,
  DEFAULT_BRAND_ANALYTICS_WINDOW,
  trendBarPercents,
  trendPeak,
  type BrandLogsPanelProps,
  type BrandAnalyticsPanelProps,
  type BrandAnalyticsReportProps,
  type BrandAnalytics,
  type BrandAnalyticsData,
  type BrandAnalyticsPoint,
  type BrandAnalyticsVars,
  type BrandAnalyticsWindow,
  type BrandChangeLogRow,
  type BrandTopProduct,
} from './brand';

// The OpenAI models switched on in the Tech portal: the picker every console uses, with live price and warnings.
export {
  EffortSelect,
  ModelNotice,
  ModelSelect,
  OPENAI_MODEL_FIELDS,
  OPENAI_MODEL_OPTIONS,
  RhfModelSelect,
  effortLabel,
  modelUsd,
  priceText,
  warningLabel,
  warningSeverity,
  warningText,
  type EffortSelectProps,
  type ModelSelectProps,
  type ModelView,
  type OpenAiModelOptionsData,
  type RhfModelSelectProps,
  ChatModelPicker,
  AI_CHAT_MODEL_PROVIDERS,
  DEFAULT_CHAT_MODEL_CHOICE,
  useChatModelChoice,
  type ChatModelPickerProps,
  type ChatModelChoice,
  type ChatModelOption,
  type ChatProviderOption,
} from './ai-models';
export {
  ChatMicButton,
  ChatSendButton,
  ChatVoiceStrip,
  formTextSetter,
  useChatTranscriber,
  useChatVoice,
  TRANSCRIBE_CHAT_AUDIO,
  type ChatVoice,
  type ChatVoiceBox,
} from './chat-voice';

export {
  DarkPatternAuditForm,
  type DarkPatternAudit,
  type DarkPatternAuditFormProps,
  type DarkPatternAuditInput,
  type DarkPatternAuditKeys,
} from './dark-pattern-audit';
