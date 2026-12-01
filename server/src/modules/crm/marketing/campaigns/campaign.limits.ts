/**
 * What each value of a campaign is held to. The services check it, the console's
 * forms check the same, and the AI tools are told it before they call.
 */
export const CAMPAIGN_LIMITS = {
  nameMin: 3,
  nameMax: 120,
  descriptionMax: 600,
  excludedLists: 20,
  /** People taken out of one audience by hand, and as many put back. */
  byHand: 1_000,
  subjectMin: 3,
  subjectMax: 180,
  preheaderMax: 200,
  emailBodyMax: 500_000,
  testAddresses: 10,
  audienceNameMin: 3,
  dashboardDays: 366,
} as const;

export const WHATSAPP_LIMITS = {
  campaignNameMax: 120,
  params: 30,
  paramMax: 1_024,
  buttonIndexMax: 9,
  buttonValueMax: 2_048,
  repeatDaysMax: 90,
  rateMax: 10_000,
  taxMax: 100,
  currencyMax: 4,
  weeklyCapMax: 50,
  /** How far back AiSensy's bills are read, in days. */
  bills: { min: 1, max: 90, usual: 30 },
} as const;

/** A popup's and a status's are those of one made on its own (appPopup.validator, officialStatus.validator). */
export const APP_LIMITS = {
  titleMin: 3,
  titleMax: 120,
  bodyMin: 5,
  bodyMax: 1_000,
  /** The address of a picture or a video, and a link. */
  urlMax: 600,
  ctaLabelMax: 60,
  ctaUrlMax: 500,
  captionMax: 300,
} as const;

/** The numbers of Campaign Settings, each from the least to the most it may be. */
export const SETTING_RANGES = {
  attribution_days: [1, 90],
  email_per_minute: [1, 1_000],
  email_cap_count: [0, 50],
  email_cap_days: [1, 90],
  whatsapp_per_minute: [1, 600],
  whatsapp_low_wallet: [0, 10_000_000],
  app_per_minute: [1, 100_000],
  popup_days: [1, 365],
  social_sync_hours: [1, 168],
  social_insight_days: [1, 365],
} as const satisfies Readonly<Record<string, readonly [number, number]>>;
