/**
 * @duncit/ui — shared MUI portal primitives.
 *
 * One copy of the KPI stat tile, status chip, label/value detail row, page and
 * back headers, query guard trio and the debounced-value hook that every
 * portal used to hand-roll.
 */
export { SeeMoreFold, StatCard, usageColor } from './stat-card';
export { PayoutBreakdownRow } from './payout-row';
export { PayoutStatementButton, WalletHoldCard, WalletLedgerRow } from './wallet-ledger';
export type {
  PayoutStatementButtonProps,
  PayoutStatementFile,
  WalletHoldCardProps,
  WalletLedgerRowProps,
} from './wallet-ledger';
export type { PayoutBreakdownRowProps, PayoutRowLine } from './payout-row';
export type { SeeMoreFoldProps, StatCardBarColor, StatCardIconBox, StatCardLayout, StatCardProps } from './stat-card';
export { STATUS_CHIP_COLORS, StatusChip } from './StatusChip';
export type { StatusChipColor, StatusChipProps, StatusColorMap } from './StatusChip';
export { ChipList } from './ChipList';
export type { ChipListProps } from './ChipList';
export { VenueChatThreadList } from './venue-chat/VenueChatThreadList';
export type { VenueChatThreadListProps, VenueChatThreadListRow } from './venue-chat/VenueChatThreadList';
export { InfoRow } from './InfoRow';
export { PlatformIcons, USER_PLATFORMS, orderedPlatforms, platformLabel, usePlatformText } from './platform-icons';
export type { PlatformIconsProps, PlatformText, UserPlatformKey } from './platform-icons';
export { IntegrationLogo } from './IntegrationLogo';
export { BrandSocialLinks, BRAND_SOCIAL_ICONS } from './brand-social';
export type { BrandSocialLinksProps } from './brand-social';
export type { IntegrationLogoProps, IntegrationVendor } from './IntegrationLogo';
export type { InfoRowProps, InfoRowVariant } from './InfoRow';
export { ImagePreview } from './ImagePreview';
export type { ImagePreviewProps } from './ImagePreview';
export { CopyButton } from './CopyButton';
export type { CopyButtonProps } from './CopyButton';
export { TranscriptBubble } from './TranscriptBubble';
export type { TranscriptBubbleProps } from './TranscriptBubble';
export { CodeBlock } from './CodeBlock';
export type { CodeBlockProps } from './CodeBlock';
export { PartnerMcpConnections } from './partner-mcp/PartnerMcpConnections';
export type { PartnerMcpConnectionsProps } from './partner-mcp/PartnerMcpConnections';
export { DetailsDrawer } from './DetailsDrawer';
export type { DetailsDrawerProps } from './DetailsDrawer';
export { vocabularyColors, vocabularyOptions } from './chipVocabulary';
export type { ChipVocabulary, ChipVocabularyEntry } from './chipVocabulary';
export { primaryHeroBackground } from './primaryHero';
export { PageHeader } from './PageHeader';
export type { PageHeaderProps } from './PageHeader';
export { BackButton, BackHeader } from './BackHeader';
export type { BackButtonProps, BackHeaderProps } from './BackHeader';
export { QueryGuard } from './QueryGuard';
export type { QueryGuardProps } from './QueryGuard';
export { FormActionsRow } from './FormActionsRow';
export type { FormActionsRowProps } from './FormActionsRow';
export { ActionsMenu } from './ActionsMenu';
export type { ActionsMenuItem, ActionsMenuProps } from './ActionsMenu';
export {
  Loader,
  LoadingOverlay,
  RequestProgressBar,
  TopProgressBar,
  getInFlightRequests,
  subscribeRequests,
  trackingFetch,
} from './loader';
export type { LoaderProps, LoaderVariant, LoadingOverlayProps, TopProgressBarProps } from './loader';
export { useDebouncedValue } from './useDebouncedValue';
export { useHeldValue } from './useHeldValue';
export { useRouteFocus } from './useRouteFocus';
export { mergeSx } from './mergeSx';
export { FLOATING_BAR_BASE, FLOATING_BAR_BOTTOM, VENUE_TOAST_ROOM_VAR, floatingSurfaceSx } from './floatingBar';
export { RICH_TEXT_BODY_SX } from './richTextBodySx';
export { ModerationBlockedDialog } from './ModerationBlockedDialog';
export type { BlockedViolation, ModerationBlockedDialogProps } from './ModerationBlockedDialog';
export { PodParticipationTimeline } from './PodParticipationTimeline';
export type { PodParticipationTimelineProps } from './PodParticipationTimeline';
export { LanguageSelect } from './LanguageSelect';
export type { LanguageOption, LanguageSelectProps } from './LanguageSelect';
export { MuiIconPicker } from './mui-icon/MuiIconPicker';
export type { MuiIconPickerProps } from './mui-icon/MuiIconPicker';
export { useMuiIcons } from './mui-icon/useMuiIcons';
export type { MuiIcons } from './mui-icon/useMuiIcons';
export { default as AttendanceChip } from './AttendanceChip';
export type { PodAttendanceSummary } from './AttendanceChip';
export { default as PodSeatsCell } from './PodSeatsCell';
export { EarningsSplitView, FinanceWaterfallList, buildWaterfallLines } from './finance-waterfall';
export type { EarningsSplitViewProps } from './finance-waterfall';
export { VenueBillSummary } from './finance-waterfall';
export type { VenueBillSummaryProps } from './finance-waterfall';
export type { PodFinanceWaterfall, WaterfallLine, WaterfallTranslate } from './finance-waterfall';
export { fallbackT } from './i18n/useTranslation';
export { ColorModeChoice, ColorThemeSwatches } from './appearance';
export type {
  ColorModeChoiceProps,
  ColorModeChoiceValue,
  ColorThemeSwatch,
  ColorThemeSwatchesProps,
} from './appearance';
export { SpotsStepper, buildSpotsLabels, mwebSpotsLabels, shellSpotsLabels } from './spots';
export type { SpotsStepperLabels, SpotsStepperProps, SpotsTranslate } from './spots';
export { CartControlNoticeChip, CartQuantityControl, useCartControlNotice } from './cart-control';
export type {
  CartControlNoticeChipProps,
  CartControlSize,
  CartQuantityControlProps,
} from './cart-control';
export { SmartIncentiveField, SmartIncentiveInfoDialog } from './smart-incentive';
export type { SmartIncentiveFieldProps, SmartIncentiveInfoDialogProps } from './smart-incentive';
export { SectionCard } from './SectionCard';
export type { SectionCardProps } from './SectionCard';
export { DistributionCard } from './DistributionCard';
export type { DistributionBucket, DistributionCardProps } from './DistributionCard';
export { FillViewport } from './FillViewport';
export type { FillViewportProps } from './FillViewport';
export { chartSeriesColor } from './chartSeriesColor';
export { categoryAxis, chartTooltip, lineTrendDataset, lineTrendOptions, valueAxis } from './chartFrame';
export { SidebarList, countBadge } from './sidebar-list';
export type { SidebarFilter, SidebarItem, SidebarListProps, SidebarOption } from './sidebar-list';
export { ScrollRail } from './ScrollRail';
export type { ScrollRailProps } from './ScrollRail';
export { loadRazorpay, openRazorpayCheckout } from './razorpay';
export type { RazorpayOrderData, RazorpaySheetData, RazorpaySignature } from './razorpay';
export { DuncitErrorBoundary, ErrorFallback } from './error-boundary';
export type { BoundaryLogger, DuncitErrorBoundaryProps, ErrorFallbackProps } from './error-boundary';
export { playMessagePing } from './sounds';
export { OccasionBoundary, OccasionEffects, OccasionGreeting, OccasionLayer, runOccasionCanvas } from './occasion';
export type {
  OccasionBoundaryProps,
  OccasionCanvasOptions,
  OccasionEffectsProps,
  OccasionGreetingProps,
  OccasionLayerProps,
} from './occasion';
export { EmptyState, HelpTip, PageIntro, PortalTour, useFirstRunTour } from './guide';
export type {
  EmptyStateProps,
  FirstRunTour,
  HelpTipProps,
  PageIntroProps,
  PortalTourProps,
  PortalTourStep,
} from './guide';
export { DictationBar, DictationMicButton, useDictation, useDictationMode } from './dictation';
export type { DictationBarLabels, DictationBarProps, DictationMicButtonProps, DictationModeLabels, DictationOptions, DictationRefusal } from './dictation';
