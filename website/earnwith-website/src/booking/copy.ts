import { interpolate } from '@duncit/i18n';

/**
 * The booking's words, resolved by the page at build time (server catalogue
 * first, the shipped bundle when a key is missing) and handed to the island
 * as one prop — the browser never fetches the catalogue itself.
 *
 * Every key is a literal `t('…')`: scripts/verify-translation-keys.mjs reads
 * source for literal keys, and a composed one reads as never rendered.
 */
type Translate = (key: string) => string;

export const bookingCopy = (t: Translate) => ({
  stepCategory: t('earnRoles.booking.stepCategory'),
  stepSurvey: t('earnRoles.booking.stepSurvey'),
  stepSlot: t('earnRoles.booking.stepSlot'),
  stepDetails: t('earnRoles.booking.stepDetails'),
  stepVerify: t('earnRoles.booking.stepVerify'),
  progress: t('earnRoles.booking.progress'),
  back: t('earnRoles.booking.back'),
  continue: t('earnRoles.booking.continue'),
  loading: t('earnRoles.booking.loading'),
  retry: t('earnRoles.booking.retry'),
  loadFailed: t('earnRoles.booking.loadFailed'),
  categoryHeading: t('earnRoles.booking.categoryHeading'),
  categoryText: t('earnRoles.booking.categoryText'),
  superLabel: t('earnRoles.booking.superLabel'),
  categoryLabel: t('earnRoles.booking.categoryLabel'),
  subLabel: t('earnRoles.booking.subLabel'),
  choose: t('earnRoles.booking.choose'),
  pickSuper: t('earnRoles.booking.pickSuper'),
  pickCategory: t('earnRoles.booking.pickCategory'),
  pickSub: t('earnRoles.booking.pickSub'),
  surveyFallbackTitle: t('earnRoles.booking.surveyFallbackTitle'),
  required: t('earnRoles.booking.required'),
  chooseOne: t('earnRoles.booking.chooseOne'),
  chooseMany: t('earnRoles.booking.chooseMany'),
  answerPlaceholder: t('earnRoles.booking.answerPlaceholder'),
  slotHeading: t('earnRoles.booking.slotHeading'),
  slotText: t('earnRoles.booking.slotText'),
  noSlots: t('earnRoles.booking.noSlots'),
  pickSlot: t('earnRoles.booking.pickSlot'),
  detailsHeading: t('earnRoles.booking.detailsHeading'),
  nameLabel: t('earnRoles.booking.nameLabel'),
  emailLabel: t('earnRoles.booking.emailLabel'),
  dialLabel: t('earnRoles.booking.dialLabel'),
  phoneLabel: t('earnRoles.booking.phoneLabel'),
  notesLabel: t('earnRoles.booking.notesLabel'),
  nameRequired: t('earnRoles.booking.nameRequired'),
  nameInvalid: t('earnRoles.booking.nameInvalid'),
  emailInvalid: t('earnRoles.booking.emailInvalid'),
  dialInvalid: t('earnRoles.booking.dialInvalid'),
  phoneInvalid: t('earnRoles.booking.phoneInvalid'),
  notesTooLong: t('earnRoles.booking.notesTooLong'),
  accountSwitch: t('earnRoles.booking.accountSwitch'),
  accountSwitchHelp: t('earnRoles.booking.accountSwitchHelp'),
  ageLabel: t('earnRoles.booking.ageLabel'),
  ageRequired: t('earnRoles.booking.ageRequired'),
  policyLabel: t('earnRoles.booking.policyLabel'),
  policyRequired: t('earnRoles.booking.policyRequired'),
  detailsSubmit: t('earnRoles.booking.detailsSubmit'),
  emailHeading: t('earnRoles.booking.emailHeading'),
  emailText: t('earnRoles.booking.emailText'),
  sendCode: t('earnRoles.booking.sendCode'),
  sending: t('earnRoles.booking.sending'),
  codeLabel: t('earnRoles.booking.codeLabel'),
  codeInvalid: t('earnRoles.booking.codeInvalid'),
  verify: t('earnRoles.booking.verify'),
  verifying: t('earnRoles.booking.verifying'),
  resend: t('earnRoles.booking.resend'),
  codeSentTo: t('earnRoles.booking.codeSentTo'),
  testCode: t('earnRoles.booking.testCode'),
  whatsappHeading: t('earnRoles.booking.whatsappHeading'),
  whatsappText: t('earnRoles.booking.whatsappText'),
  hasAccount: t('earnRoles.booking.hasAccount'),
  booking: t('earnRoles.booking.booking'),
  doneHeading: t('earnRoles.booking.doneHeading'),
  doneText: t('earnRoles.booking.doneText'),
  doneRequest: t('earnRoles.booking.doneRequest'),
  doneAccount: t('earnRoles.booking.doneAccount'),
  doneApp: t('earnRoles.booking.doneApp'),
  doneHome: t('earnRoles.booking.doneHome'),
  genericError: t('earnRoles.booking.genericError'),
  boundaryTitle: t('earnRoles.booking.boundaryTitle'),
  boundaryText: t('earnRoles.booking.boundaryText'),
  boundaryRetry: t('earnRoles.booking.boundaryRetry'),
  boundaryReport: t('earnRoles.booking.boundaryReport'),
  boundaryReported: t('earnRoles.booking.boundaryReported'),
  boundaryReference: t('earnRoles.booking.boundaryReference'),
});

export type BookingCopy = ReturnType<typeof bookingCopy>;

/** A sentence with its `{placeholders}` filled. */
export const fill = (template: string, vars: Record<string, string | number>): string => interpolate(template, vars);
