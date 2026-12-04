/**
 * One club's WhatsApp automation as the form edits it. The rules live in
 * @duncit/forms/schemas, shared with the native app's Club WhatsApp screen;
 * the panel keeps its own short names.
 */
export {
  CLUB_WA_BATCH_WINDOWS as BATCH_WINDOWS,
  CLUB_WA_BLANK_DESTINATION as BLANK_DESTINATION,
  CLUB_WA_FOLLOWER_EVERY_BOUNDS as FOLLOWER_EVERY_BOUNDS,
  CLUB_WA_FOLLOWER_MODES as FOLLOWER_MODES,
  CLUB_WA_INTERVAL_BOUNDS as INTERVAL_BOUNDS,
  CLUB_WA_TEMPLATE_MAX as TEMPLATE_MAX,
  CLUB_WA_TRIGGERS as TRIGGERS,
  CLUB_WA_WELCOME_MAX as WELCOME_MAX,
  clubWaGroupKey as groupKey,
  makeClubWaSettingsSchema as settingsSchema,
  toClubWaSettingsForm as toSettingsForm,
  toClubWaSettingsInput as toSettingsInput,
  type ClubWaDestinationValues as DestinationForm,
  type ClubWaSettingsFormInput as SettingsFormInput,
  type ClubWaSettingsMessages as SettingsMessages,
  type ClubWaSettingsValues as SettingsForm,
} from '@duncit/forms/schemas';
