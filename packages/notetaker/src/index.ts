/**
 * @duncit/notetaker — Duncit Meeting Notetaker for the portals.
 *
 * One engine, four consoles (AI, CRM, Onboarding, Employee), each seeing only
 * its own meetings, plus the Tech console's health and settings. Forms follow
 * @duncit/forms/schemas (`makeNotetaker*Schema`); copy is `notetaker.*`.
 */
export { default as NotetakerConsole, type NotetakerConsoleProps } from './console/NotetakerConsole';
export { default as NotetakerMeetingDetail, type NotetakerMeetingDetailProps } from './detail/NotetakerMeetingDetail';
export { default as NotetakerMeetingPage } from './detail/NotetakerMeetingPage';
export { default as NotetakerTechPage } from './tech/NotetakerTechPage';
export { default as LeadMeetingsPanel, type LeadMeetingsPanelProps } from './linked/LeadMeetingsPanel';
export { default as OnboardingMeetingNotetaker, type OnboardingMeetingNotetakerProps } from './linked/OnboardingMeetingNotetaker';
export { default as LinkedMeetingsPanel, type LinkedMeetingsPanelProps } from './linked/LinkedMeetingsPanel';
export { NotetakerScheduleForm, type NotetakerScheduleFormProps, type NotetakerScheduleFormValues } from './forms/notetaker-schedule';
export { NotetakerNotesForm, type NotetakerNotesFormProps } from './forms/notetaker-notes';
export { NotetakerActionItemsForm } from './forms/notetaker-action-items';
export { NotetakerSettingsForm, type NotetakerSettingsFormProps } from './forms/notetaker-settings';
export { clockOf, deliveryActions, DELIVERY_STATUS_COLORS, durationText, exportFileOf, isInCall, meetingActions, NOTES_STATUS_COLORS, shouldPoll, shouldPollDeliveries, STATUS_COLORS, type MeetingActions } from './meeting';
export { healthTiles, type HealthTile } from './tech/health';
export { notetakerFallbackT, useTranslation as useNotetakerTranslation } from './i18n';
export * from './operations';
