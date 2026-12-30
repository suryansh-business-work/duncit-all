import {
  AI_LIMITS_BUNDLE,
  AI_MONITORING_BUNDLE,
  CAMPAIGN_HISTORY_BUNDLE,
  CRM_APP_BUNDLE,
  CRM_BUNDLE,
  CRM_WA_BUNDLE,
  CRM_WA_GEN_BUNDLE,
  CRM_FUNNEL_BUNDLE,
  CRM_LEADS_DASHBOARD_BUNDLE,
  CRM_MY_ACTIVITY_BUNDLE,
  CRM_WA_LEADS_BUNDLE,
  EXTERNAL_SURVEYS_BUNDLE,
  EXTERNAL_SURVEY_RECORDS_BUNDLE,
  GLOBAL_SEARCH_BUNDLE,
  MAIL_PREFERENCE_BUNDLE,
  MARKETING_BUNDLE,
  MWEB_BUNDLE,
  NOTETAKER_BUNDLE,
  OTP_TIMER_BUNDLE,
  SESSION_BUNDLE,
  SHELL_BUNDLE,
  SOCIAL_CHATS_BUNDLE,
  STRATEGIC_BUNDLE,
  UI_BUNDLE,
  VERIFICATION_BUNDLE,
  WHATSAPP_BUNDLE,
  catalogueBranch,
  createTranslator,
  flattenCatalogue,
  type NestedCatalogue,
  type Translator,
} from '@duncit/i18n';

/**
 * The app's LOCAL FALLBACK copy (rule 24: server first, this only when the
 * server has no translation): the app's own `crmApp.*`, the portal's `crm.*`
 * and `shell.*` (Security Verification, common words — the same sentences the
 * CRM portal shows), `ui.*` for the error boundary, and only the `mweb.auth`
 * validation messages the shared login schema (@duncit/forms/schemas) uses,
 * and the portal login card's own `session.login.*` (the same sign-in copy).
 */
const mweb = MWEB_BUNDLE.mweb as NestedCatalogue;
const session = SESSION_BUNDLE.session as NestedCatalogue;

export const CRM_FALLBACK: NestedCatalogue = {
  ...CRM_APP_BUNDLE,
  // aiLimits.*: the AI usage screen and the "limit reached" dialog, as the CRM portal shows them.
  ...AI_LIMITS_BUNDLE,
  // aiMonitoring.*: the notice beside every upload field.
  ...AI_MONITORING_BUNDLE,
  ...CRM_BUNDLE,
  ...CAMPAIGN_HISTORY_BUNDLE,
  ...CRM_WA_BUNDLE,
  ...CRM_WA_GEN_BUNDLE,
  ...CRM_FUNNEL_BUNDLE,
  ...CRM_LEADS_DASHBOARD_BUNDLE,
  // crmMyActivity.*: the Home tab's Your recent activity card, worded as the portal's home.
  ...CRM_MY_ACTIVITY_BUNDLE,
  ...CRM_WA_LEADS_BUNDLE,
  ...SOCIAL_CHATS_BUNDLE,
  // strategic.*: a lead's Strategic Network tab, worded as the portals word it.
  ...STRATEGIC_BUNDLE,
  // notetaker.*: CRM › Note Taker and a lead's Meetings tab, worded as the portal's page (@duncit/notetaker).
  ...NOTETAKER_BUNDLE,
  // otpTimer.*: how long an emailed code still works, and when another may be asked for.
  ...OTP_TIMER_BUNDLE,
  // shell.globalSearch.*: the header search's words, shared with the portals' search dialog.
  shell: {
    ...catalogueBranch(SHELL_BUNDLE, 'shell'),
    globalSearch: catalogueBranch(catalogueBranch(GLOBAL_SEARCH_BUNDLE, 'shell'), 'globalSearch'),
  },
  ...UI_BUNDLE,
  // verification.*: the Verification tab's row names, statuses and vendor notes, as the portal's tab shows them.
  ...VERIFICATION_BUNDLE,
  // externalSurveyRecords.* + the shared survey labels: the External Surveys tab, worded as the portal's tab.
  ...EXTERNAL_SURVEY_RECORDS_BUNDLE,
  externalSurveys: {
    common: catalogueBranch(catalogueBranch(EXTERNAL_SURVEYS_BUNDLE, 'externalSurveys'), 'common'),
  },
  // The profile screen's email and WhatsApp switches, and the mweb.* keys the shared
  // profile and password rules word their messages with (the portal's profile page ships the same).
  ...MAIL_PREFERENCE_BUNDLE,
  whatsappPreference: catalogueBranch(WHATSAPP_BUNDLE, 'whatsappPreference'),
  // WhatsApp Groups speaks marketing.waHub.*, the words of the portal panel (@duncit/whatsapp-groups).
  marketing: { waHub: catalogueBranch(catalogueBranch(MARKETING_BUNDLE, 'marketing'), 'waHub') },
  mweb: {
    auth: mweb.auth as NestedCatalogue,
    signup: mweb.signup as NestedCatalogue,
    common: {
      language: catalogueBranch(mweb, 'common').language ?? '',
      languageHint: catalogueBranch(mweb, 'common').languageHint ?? '',
      languageSaved: catalogueBranch(mweb, 'common').languageSaved ?? '',
    },
    accountEdit: catalogueBranch(mweb, 'accountEdit'),
    changePassword: catalogueBranch(mweb, 'changePassword'),
    commPreference: catalogueBranch(mweb, 'commPreference'),
    resetPassword: {
      validation: catalogueBranch(catalogueBranch(mweb, 'resetPassword'), 'validation'),
    },
  },
  session: { login: session.login as NestedCatalogue },
};

export const CRM_FALLBACK_FLAT = flattenCatalogue(CRM_FALLBACK);

export type Translate = Translator['t'];

/** The bundled English, for code that runs outside React (schemas, the background sync). */
export const fallbackT: Translate = createTranslator({
  locale: 'en-IN',
  fallback: CRM_FALLBACK_FLAT,
}).t;
