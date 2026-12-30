export { AppLocaleProvider } from './AppLocaleProvider';
export { DuncitLocalizationProvider } from './DuncitLocalizationProvider';
export type { DuncitLocalizationProviderProps } from './DuncitLocalizationProvider';
export { PUBLIC_APP_SETTINGS, useDateFormat } from './useDateFormat';
export type { DateInput, UseDateFormatOptions } from './useDateFormat';
export {
  LANGUAGE_PREFERENCE_FLAG,
  PUBLIC_FEATURE_FLAGS,
  useFeatureFlag,
  useFeatureFlagState,
  useFeatureFlags,
} from './useFeatureFlag';
export type { FeatureFlagState } from './useFeatureFlag';
export { PRODUCT_VISIBILITY_FLAG, useProductVisibility } from './useProductVisibility';
export { MY_TABLE_API_ACCESS, useTableApiAccess } from './useTableApiAccess';
export type { TableApiAccess } from './useTableApiAccess';
export type { ProductVisibility } from './useProductVisibility';
export { applyPageMeta, pageTitle, usePageMeta } from './usePageMeta';
export type { PageMetaInput } from './usePageMeta';
export { OtpExpiry, useOtpTimer, type OtpTimerView } from './otp-timer';
export type { OtpAnswer } from '@duncit/utils';
export { useSession } from './useSession';
export type { SessionValue } from './useSession';
// The session shape and its pure derivations, re-exported so a surface reads
// one package rather than importing @duncit/user-core alongside this one.
export {
  accountEmail,
  accountName,
  can,
  canAny,
  hasAppAccess,
  initials,
  normalizeMe,
  type FeatureFlags,
  type SessionDevice,
  type SessionSnapshot,
  type SessionStatus,
  type SessionUser,
} from '@duncit/user-core';
// Re-exported so every portal gets the shared clock/formatter from one place.
export {
  DEFAULT_TIME_SOURCE,
  TIME_SOURCES,
  ambientDateFormat,
  ambientDateFormatter,
  ambientTimeFormat,
  createClock,
  createDateFormatter,
  formatDate,
  formatDateTime,
  formatDay,
  formatElapsedMs,
  formatTime,
  isPickerSafeFormat,
  keyboardPattern,
  muiDateFormats,
  patternPlaceholder,
  setAmbientDateSettings,
  subscribeAmbientDateSettings,
  unsupportedPickerTokens,
  usesTwelveHourClock,
  resetServerTimeStamp,
  stampServerTime,
  resolveActiveOccasion,
  dateToTimeOfDay,
  timeOfDayToDate,
  resolveNow,
  toEpochMs,
  toTimeSource,
  type Clock,
  type ClockInput,
  type DateFormatter,
  type OccasionWindow,
  type TimeSource,
} from '@duncit/datetime';
export {
  createBundleTranslation,
  LocaleProvider,
  PUBLIC_LOCALES,
  PUBLIC_NAMESPACE_TRANSLATIONS,
  PUBLIC_TRANSLATIONS,
  useTranslation,
} from './useTranslation';
// Every catalogue and translation helper @duncit/i18n publishes — re-exported whole, so a new
// bundle is registered once (in @duncit/i18n) instead of in two hand-kept lists.
export * from '@duncit/i18n';
